/**
 * Minimal RFC-4180-style CSV parser: handles quoted fields, escaped quotes
 * and CRLF. Returns rows of string cells; the caller validates content.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const input = text.replace(/^\uFEFF/, ""); // strip BOM

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  // last field/row without trailing newline
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);

  return rows;
}

/** Case-insensitive header lookup; returns null when a column is missing. */
export function headerIndex(
  headers: string[],
  name: string,
): number | null {
  const idx = headers.findIndex(
    (h) => h.trim().toLowerCase() === name.toLowerCase(),
  );
  return idx === -1 ? null : idx;
}

export function cell(
  row: string[],
  idx: number | null,
): string | undefined {
  if (idx === null) return undefined;
  const value = row[idx]?.trim();
  return value === "" ? undefined : value;
}

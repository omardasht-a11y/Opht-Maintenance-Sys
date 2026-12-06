/**
 * RFC-4180-compliant CSV parser: handles quoted fields (only when the quote
 * opens the field), escaped double quotes, and CRLF/LF line endings.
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

    if (char === '"' && field.length === 0) {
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

/**
 * Escapes a value for safe CSV export, neutralizing spreadsheet formula
 * injection (=, +, -, @, tab, CR) and quoting cells with commas/quotes/newlines.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

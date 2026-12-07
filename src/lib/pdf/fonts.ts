import path from "path";
import { Font } from "@react-pdf/renderer";
import type { Locale } from "@/lib/i18n/messages";

let registered = false;

/**
 * Registers the local self-hosted IBM Plex Sans Arabic WOFF fonts once for
 * @react-pdf/renderer so Arabic PDFs render real, selectable vector glyphs
 * without external network requests.
 */
export function ensurePdfFontsRegistered() {
  if (registered) return;
  const dir = path.join(
    process.cwd(),
    "node_modules",
    "@fontsource",
    "ibm-plex-sans-arabic",
    "files",
  );
  Font.register({
    family: "IBMPlexArabic",
    fonts: [
      {
        src: path.join(dir, "ibm-plex-sans-arabic-arabic-400-normal.woff"),
        fontWeight: 400,
      },
      {
        src: path.join(dir, "ibm-plex-sans-arabic-arabic-700-normal.woff"),
        fontWeight: 700,
      },
    ],
  });
  registered = true;
}

export function pdfFontFamily(locale: Locale): string | string[] {
  if (locale === "ar") {
    ensurePdfFontsRegistered();
    return ["IBMPlexArabic", "Helvetica"];
  }
  return "Helvetica";
}

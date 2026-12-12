// U+015F/U+0163/U+015E/U+0162 (cedilla) -> U+0219/U+021B/U+0218/U+021A (comma-below)
const CEDILLA: Record<string, string> = {
  "\u015F": "\u0219",
  "\u0163": "\u021B",
  "\u015E": "\u0218",
  "\u0162": "\u021A",
};

/** NFC, cedilla letters to comma-below, trimmed. */
export function normalizeText(s: string): string {
  return s.normalize("NFC").replace(/[\u015F\u0163\u015E\u0162]/g, (c) => CEDILLA[c]).trim();
}

import { MAX_CONTRACT_BYTES } from "../../lib/documente/schema";

export type ContractFileCheck = { ok: true; sha256: string; size: number } | { ok: false; message: string };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/** Checks the owner contract in the browser before anything is created: size, PDF header, and that pdf-lib can open it. */
export async function checkContractFile(bytes: Uint8Array): Promise<ContractFileCheck> {
  if (bytes.length === 0 || bytes.length > MAX_CONTRACT_BYTES) return { ok: false, message: "Fișierul trebuie să aibă cel mult 5 MB." };
  if (!PDF_MAGIC.every((b, i) => bytes[i] === b)) {
    return { ok: false, message: "Fișierul nu este un PDF. Exportă contractul din Word ca PDF." };
  }
  try {
    const { PDFDocument } = await import("pdf-lib");
    // getPageCount: a damaged file pdf-lib "recovers" with no pages could not be copied into the final PDF either.
    const src = await PDFDocument.load(bytes);
    if (src.getPageCount() === 0) throw new Error("no pages");
    // The final PDF copies every page; a file whose pages pdf-lib cannot copy would fail only at download.
    await (await PDFDocument.create()).copyPages(src, src.getPageIndices());
  } catch {
    return { ok: false, message: "PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat)." };
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return { ok: true, sha256, size: bytes.length };
}

/** The bytes of a picked file. */
export const readFile = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer());

import { PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { checkContractFile } from "./contractFile";

const hex = async (bytes: Uint8Array) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource)), (b) => b.toString(16).padStart(2, "0")).join("");

describe("checkContractFile", () => {
  it("refuses an empty file and one over 5 MB", async () => {
    const size = { ok: false, message: "Fișierul trebuie să aibă cel mult 5 MB." };
    expect(await checkContractFile(new Uint8Array())).toEqual(size);
    expect(await checkContractFile(new Uint8Array(5242881))).toEqual(size);
  });
  it("refuses a Word file renamed to .pdf", async () => {
    const docx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    expect(await checkContractFile(docx)).toEqual({ ok: false, message: "Fișierul nu este un PDF. Exportă contractul din Word ca PDF." });
  });
  it("accepts a valid PDF with its size and hex SHA-256", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const bytes = await doc.save();
    expect(await checkContractFile(bytes)).toEqual({ ok: true, sha256: await hex(bytes), size: bytes.length });
  });
  it("refuses an encrypted PDF", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.context.trailerInfo.Encrypt = doc.context.register(doc.context.obj({ Filter: "Standard", V: 1, R: 2, P: -4 }));
    expect(await checkContractFile(await doc.save())).toEqual({ ok: false, message: "PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat)." });
  });
  it("refuses a PDF that cannot be read", async () => {
    const broken = new TextEncoder().encode("%PDF-1.7\nthis is not a pdf body");
    expect(await checkContractFile(broken)).toEqual({ ok: false, message: "PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat)." });
  });
  it("refuses a PDF that opens but whose pages cannot be copied into the final PDF", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.getPage(0).node.set(PDFName.of("Parent"), PDFNumber.of(5));
    expect(await checkContractFile(await doc.save())).toEqual({ ok: false, message: "PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat)." });
  });
});

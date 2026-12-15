import { readFileSync } from "node:fs";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFPage } from "pdf-lib";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getTemplate, type DocData, type SignerFields } from "../documente";
import type { Evidence } from "./layout";
import { renderPdf } from "./render";

const template = getTemplate("rezervare_vanzare");
const signer = Object.fromEntries(template.signerKeys.map((k) => [k, "Text"])) as unknown as SignerFields;
const data: DocData = {
  template,
  deal: Object.fromEntries(template.dealKeys.map((k) => [k, "Valoare"])),
  signers: Object.fromEntries(template.roles.map((r) => [r, signer])),
};
const evidence = (inProgress: boolean): Evidence => ({
  documentId: "doc-1",
  documentSha256: "a".repeat(64),
  inProgress,
  signers: template.roles.map((role) => ({ role, nume: "Ion", signedAt: "2026-03-29T08:30:00Z", telefon: "0712345678", ip: "1.2.3.4" })),
});

async function twoPageOriginal(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 400]);
  pdf.addPage([500, 700]);
  return pdf.save();
}

/** Decoded content stream bytes of a page, "" when it draws nothing. */
function contentOf(pdf: PDFDocument, page: PDFPage): string {
  const c = page.node.Contents();
  const streams = c && "asArray" in c ? c.asArray() : c ? [c] : [];
  return streams
    .map((ref) => pdf.context.lookup(ref))
    .map((s) => Buffer.from(decodePDFRawStream(s as PDFRawStream).decode()).toString("latin1"))
    .join("");
}

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const file = readFileSync(`public/fonts/${url.split("/").pop()}`);
    return { ok: true, arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) };
  });
});
afterEach(() => vi.clearAllMocks());

describe("renderPdf with an original", () => {
  it("puts the original pages first", async () => {
    const plain = await PDFDocument.load(await renderPdf(data, evidence(false), {}));
    const out = await PDFDocument.load(await renderPdf(data, evidence(false), {}, [], await twoPageOriginal()));
    expect(out.getPageCount()).toBe(plain.getPageCount() + 2);
    expect(out.getPage(0).getSize()).toEqual({ width: 300, height: 400 });
    expect(out.getPage(1).getSize()).toEqual({ width: 500, height: 700 });
    expect(out.getPage(2).getWidth()).toBeCloseTo(595.28);
  });

  it("stamps the original pages only while in progress", async () => {
    const original = await twoPageOriginal();
    const done = await PDFDocument.load(await renderPdf(data, evidence(false), {}, [], original));
    const open = await PDFDocument.load(await renderPdf(data, evidence(true), {}, [], original));
    for (const i of [0, 1]) {
      expect(contentOf(done, done.getPage(i))).toBe("");
      expect(contentOf(open, open.getPage(i))).toContain("Tj");
    }
    expect(contentOf(open, open.getPage(0))).toContain("0.7 0.1 0.1 rg");
    expect(open.getPage(0).node.Resources()?.has(PDFName.of("Font"))).toBe(true);
  });
});

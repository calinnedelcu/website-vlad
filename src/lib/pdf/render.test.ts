import { readFileSync } from "node:fs";
import { degrees, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFPage } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const file = readFileSync(`public/fonts/${url.split("/").pop()}`);
    return { ok: true, arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) };
  });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** Rounded, with -0 turned into 0 so toEqual compares cleanly. */
const rounded = (n: number) => Math.round(n) + 0;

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

  /** The mark's text matrix [a, b, c, d, e, f] on the first page of a one-page original made by `make`. */
  async function markMatrix(make: (page: PDFPage) => void): Promise<number[]> {
    const src = await PDFDocument.create();
    make(src.addPage([300, 400]));
    const out = await PDFDocument.load(await renderPdf(data, evidence(true), {}, [], await src.save()));
    const m = /([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) Tm/.exec(contentOf(out, out.getPage(0)));
    return m!.slice(1).map(Number);
  }
  it("places the mark at the top of an offset MediaBox", async () => {
    const [, , , , e, f] = await markMatrix((p) => p.setMediaBox(0, 100, 300, 400));
    expect(f).toBe(100 + 400 - 14);
    expect(e).toBeGreaterThan(0);
    expect(e).toBeLessThan(150);
  });

  it("places the mark at the top of a CropBox smaller than the MediaBox", async () => {
    const [, , , , e, f] = await markMatrix((p) => p.setCropBox(20, 30, 200, 300));
    expect(f).toBe(30 + 300 - 14);
    expect(e).toBeGreaterThan(20);
    expect(e).toBeLessThan(120);
  });

  it("rotates the mark with a /Rotate 90 page so it reads across the visual top", async () => {
    const [a, b, c, d, e, f] = await markMatrix((p) => p.setRotation(degrees(90)));
    expect([a, b, c, d].map(rounded)).toEqual([0, 1, -1, 0]);
    expect(e).toBe(14);
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(200);
  });

  it("rotates the mark for /Rotate 180 and 270 too", async () => {
    const r180 = await markMatrix((p) => p.setRotation(degrees(180)));
    expect(r180.slice(0, 4).map(rounded)).toEqual([-1, 0, 0, -1]);
    expect(r180[5]).toBe(14);
    const r270 = await markMatrix((p) => p.setRotation(degrees(270)));
    expect(r270.slice(0, 4).map(rounded)).toEqual([0, -1, 1, 0]);
    expect(r270[4]).toBe(300 - 14);
  });
});

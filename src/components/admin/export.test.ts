import { describe, expect, it } from "vitest";
import type { DocDetail } from "../../lib/documente/api-types";
import { buildExportFiles, exportZipName, fileBase } from "./export";

const detail = (over: Partial<DocDetail> = {}): DocDetail => ({
  documentId: "11111111-2222-3333-4444-555555555555",
  kind: "rezervare_vanzare",
  status: "semnat",
  requestId: null,
  propertySlug: "p",
  propertyTitle: "Apartament Cișmigiu, 4 camere",
  dealFields: { adresa: "Strada X" },
  templateVersion: "rezervare_vanzare@1",
  documentSha256: "ab".repeat(32),
  createdAt: "2026-01-01T00:00:00Z",
  cancelledAt: null,
  fileUploaded: false,
  signers: [
    { id: "s1", role: "proprietar", state: "signed", expiresAt: "x", fields: { nume: "Ana Pop", telefon: "0711" }, consentAt: "t", signedAt: "2026-01-02T10:00:00Z", signatureKey: "k1", ip: "1.2.3.4", userAgent: "ua", textSha256: "h" },
    { id: "s2", role: "client", state: "signed", expiresAt: "x", fields: { nume: "Ion Ene", telefon: "0722" }, consentAt: "t", signedAt: "2026-01-02T11:00:00Z", signatureKey: "k2", ip: null, userAgent: null, textSha256: "h" },
  ],
  events: [],
  ...over,
});

describe("exportZipName", () => {
  it("is export-YYYY-MM-DD.zip on the Bucharest date", () => {
    expect(exportZipName(new Date("2026-12-14T10:00:00Z"))).toBe("export-2026-12-14.zip");
    expect(exportZipName(new Date("2026-12-14T22:30:00Z"))).toBe("export-2026-12-15.zip"); // already the 15th in Bucharest
  });
});

describe("fileBase", () => {
  it("is ASCII, readable and unique per document", () => {
    expect(fileBase(detail())).toBe("rezervare_vanzare-apartament-cismigiu-4-camere-11111111");
    expect(fileBase(detail({ propertyTitle: "///" }))).toBe("rezervare_vanzare-document-11111111");
  });
});

describe("buildExportFiles", () => {
  const sig = new Uint8Array([1, 2, 3]);
  const pdf = new Uint8Array([4, 5]);
  it("puts data.json, pdf/*.pdf and semnaturi/*.png in the archive", () => {
    const d = detail();
    const files = buildExportFiles(
      [{ detail: d, pdf, signatures: { proprietar: sig, client: sig } }],
      [],
      new Date("2026-12-14T10:00:00Z"),
    );
    const base = fileBase(d);
    expect(Object.keys(files).sort()).toEqual(
      ["data.json", `pdf/${base}.pdf`, `semnaturi/${base}-client.png`, `semnaturi/${base}-proprietar.png`].sort(),
    );
    expect(files[`pdf/${base}.pdf`]).toBe(pdf);
    const json = JSON.parse(new TextDecoder().decode(files["data.json"]));
    expect(json.exportedAt).toBe("2026-12-14T10:00:00.000Z");
    expect(json.documents).toHaveLength(1);
    expect(json.documents[0].documentId).toBe(d.documentId);
    expect(json.requests).toEqual([]);
  });
  it("skips the PDF and missing signatures for unsigned documents", () => {
    const files = buildExportFiles([{ detail: detail({ status: "partial" }), pdf: null, signatures: {} }], [], new Date());
    expect(Object.keys(files)).toEqual(["data.json"]);
  });
  it("export includes the contract original", () => {
    const d = detail({ kind: "contract_proprietar", status: "trimis", fileUploaded: true, signers: [] });
    const original = new Uint8Array([7, 8]);
    const files = buildExportFiles([{ detail: d, pdf: null, signatures: {}, original }], [], new Date());
    expect(files[`pdf/${fileBase(d)}-original.pdf`]).toBe(original);
  });
  it("lists skipped documents with the error in data.json", () => {
    const files = buildExportFiles([], [], new Date(), [{ id: "abc", error: "Fișierul nu există." }]);
    const json = JSON.parse(new TextDecoder().decode(files["data.json"]));
    expect(json.skipped).toEqual([{ id: "abc", error: "Fișierul nu există." }]);
  });
});

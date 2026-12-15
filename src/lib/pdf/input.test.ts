import { describe, expect, it } from "vitest";
import { canonicalText } from "../documente";
import { sha256Hex } from "../documente/canonical";
import { FileMismatchError, TemplateVersionError, toPdfInput, verifyOriginal, type PdfSource } from "./input";

const src: PdfSource = {
  documentId: "d1",
  kind: "rezervare_vanzare",
  templateVersion: "rezervare_vanzare@3",
  status: "semnat",
  deal: { pret: "100" },
  documentSha256: "abc",
  signers: [
    { role: "client", fields: { nume: "Ana Pop", telefon: "0711111111" }, signedAt: "2026-12-12T10:00:00.000Z", ip: null },
    { role: "proprietar", fields: { nume: "Ion Rus", telefon: "0722222222" }, signedAt: "2026-12-12T11:00:00.000Z", ip: "1.2.3.4" },
  ],
};

describe("toPdfInput", () => {
  it("maps a missing ip to 'necunoscut' and copies the rest into the evidence", () => {
    expect(toPdfInput(src).evidence).toEqual({
      documentId: "d1",
      documentSha256: "abc",
      inProgress: false,
      signers: [
        { role: "client", nume: "Ana Pop", signedAt: "2026-12-12T10:00:00.000Z", telefon: "0711111111", ip: "necunoscut" },
        { role: "proprietar", nume: "Ion Rus", signedAt: "2026-12-12T11:00:00.000Z", telefon: "0722222222", ip: "1.2.3.4" },
      ],
    });
  });
  it("builds the template data from deal and every signer's fields", () => {
    const { data } = toPdfInput(src);
    expect(data.template.kind).toBe("rezervare_vanzare");
    expect(data.deal).toEqual({ pret: "100" });
    expect(data.signers.client?.nume).toBe("Ana Pop");
    expect(data.signers.proprietar?.nume).toBe("Ion Rus");
  });
  it("a partly signed document keeps only who signed and withholds the others from the viewer", () => {
    const partial: PdfSource = {
      ...src,
      status: "partial",
      documentSha256: null,
      role: "client",
      signers: [
        { role: "client", fields: {}, signedAt: null, ip: null },
        { role: "proprietar", fields: { nume: "Ion Rus" }, signedAt: "2026-12-12T11:00:00.000Z", ip: null },
      ],
    };
    const { data, evidence, withheld } = toPdfInput(partial);
    expect(Object.keys(data.signers)).toEqual(["proprietar"]);
    expect(withheld).toEqual(["proprietar"]);
    expect(evidence.inProgress).toBe(true);
    expect(evidence.signers.find((s) => s.role === "client")?.signedAt).toBe("");
  });
  it("a complete document withholds nothing", () => {
    const { withheld, evidence } = toPdfInput({ ...src, role: "client" });
    expect(withheld).toEqual([]);
    expect(evidence.inProgress).toBe(false);
  });
  it("renders a document signed on an older template version with that version's text", () => {
    const { data } = toPdfInput({ ...src, templateVersion: "rezervare_vanzare@2" });
    expect(data.template.version).toBe("rezervare_vanzare@2");
    expect(canonicalText(data)).toContain("parte din surse proprii, parte din accesarea unui credit imobiliar");
  });
  it("refuses a document made with another template version", () => {
    expect(() => toPdfInput({ ...src, templateVersion: "rezervare_vanzare@0" })).toThrow(TemplateVersionError);
  });
});

describe("verifyOriginal", () => {
  const bytes = new TextEncoder().encode("contract");

  it("rejects a changed file", async () => {
    await expect(verifyOriginal(bytes, "0".repeat(64))).rejects.toThrow(FileMismatchError);
    await expect(verifyOriginal(bytes, "0".repeat(64))).rejects.toThrow("Fișierul contractului nu corespunde. Scrie-i lui Vlad.");
  });
  it("accepts the file whose hash was signed", async () => {
    const hex = await sha256Hex("contract");
    await expect(verifyOriginal(bytes, hex)).resolves.toBeUndefined();
  });
});

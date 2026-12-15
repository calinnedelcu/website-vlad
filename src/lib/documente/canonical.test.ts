import { describe, expect, it } from "vitest";
import { canonicalText, renderBlocks, sha256Hex } from "./canonical";
import { getTemplate, templateByVersion, templates } from "./index";
import { normalizeText } from "./text";
import type { DocData, DocKind, SignerFields } from "./types";

const kinds = Object.keys(templates) as DocKind[];

function filled(kind: DocKind, v = "X"): DocData {
  const template = getTemplate(kind);
  const signer = Object.fromEntries(template.signerKeys.map((k) => [k, v])) as unknown as SignerFields;
  return {
    template,
    deal: Object.fromEntries(template.dealKeys.map((k) => [k, v])),
    signers: Object.fromEntries(template.roles.map((r) => [r, signer])),
  };
}

describe("documente", () => {
  it.each(kinds)("every placeholder is bound when all fields are filled (%s)", (kind) => {
    expect(canonicalText(filled(kind))).not.toContain("{");
  });

  it.each(kinds)("dealKeys and signerKeys match the placeholders used (%s)", (kind) => {
    const t = getTemplate(kind);
    const text = t.blocks.map((b) => b.text).join("\n");
    const used = (p: string) => [...new Set([...text.matchAll(new RegExp(`\\{${p}\\.(\\w+)\\}`, "g"))].map((m) => m[1]))].sort();
    expect(used("deal")).toEqual([...t.dealKeys].sort());
    expect(used("signer")).toEqual([...t.signerKeys].sort());
  });

  it("other party block shows placeholder", () => {
    const d = filled("rezervare_vanzare");
    delete d.signers.proprietar;
    expect(canonicalText(d, "client")).toContain("Se completează de PROPRIETAR");
    expect(canonicalText(d, "client")).not.toContain("Se completează de CLIENT");
  });

  it("cedilla and comma-below hash the same", async () => {
    const hash = async (nume: string) => {
      const d = filled("fisa_vizionare");
      d.signers.client!.nume = normalizeText(nume);
      return sha256Hex(canonicalText(d, "client"));
    };
    expect(await hash("Ştefan Ţurcanu")).toBe(await hash("Ștefan Țurcanu"));
  });

  it("normalizes values at render time too", () => {
    const d = filled("fisa_vizionare");
    d.signers.client!.nume = "Ştefan Ţurcanu";
    expect(canonicalText(d, "client")).toContain("Ștefan Țurcanu");
  });

  it.each(kinds)("template text has no cedilla letters (%s)", (kind) => {
    const text = getTemplate(kind).blocks.map((b) => b.text).join("\n");
    expect(text).not.toMatch(/[şţŞŢ]/);
  });

  it("kept older templates are clean Romanian text, not mis-decoded bytes", () => {
    const text = templateByVersion("rezervare_vanzare@2")!.blocks.map((b) => b.text).join("\n");
    expect(text).toContain("PĂRȚILE");
    expect(text).not.toMatch(/[ÃÄÈÅ]/);
  });

  it("version prefix", () => {
    expect(canonicalText(filled("rezervare_inchiriere")).startsWith("rezervare_inchiriere@2\n")).toBe(true);
  });

  it("the sale reservation states where the rest of the price comes from", () => {
    const d = filled("rezervare_vanzare");
    d.deal.restPlata = "90000";
    d.deal.sursaPlata = "credit imobiliar";
    const text = canonicalText(d);
    expect(text.startsWith("rezervare_vanzare@3\n")).toBe(true);
    expect(text).toContain("90000 (X) EURO din credit imobiliar, prin virament bancar");
    expect(text).not.toContain("parte din surse proprii, parte din accesarea");
  });

  it("renderBlocks keeps block types", () => {
    const out = renderBlocks(filled("fisa_vizionare"), "client");
    expect(out.length).toBe(getTemplate("fisa_vizionare").blocks.length);
    expect(out[0].t).toBe("heading");
  });

  it("sha256Hex is the standard SHA-256", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("viewing sheet versions", () => {
  it("@2 asks for CNP and ID, and @1 stays readable with the birthdate", () => {
    const now = getTemplate("fisa_vizionare");
    expect(now.version).toBe("fisa_vizionare@2");
    const text = canonicalText({ template: now, deal: { adresa: "Str. X 1" }, signers: {} });
    expect(text).not.toContain("Data nașterii");
    const v1 = templateByVersion("fisa_vizionare@1");
    expect(v1?.signerKeys).toContain("dataNasterii");
    expect(v1?.blocks.map((b) => b.text).join("\n")).toMatch(/PĂRȚILE|Data nașterii/);
    expect(JSON.stringify(v1)).not.toMatch(/[ÃÄÈÅ]/);
  });
});

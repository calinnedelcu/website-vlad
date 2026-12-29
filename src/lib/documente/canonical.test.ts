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

  it.each(kinds)("template text has only characters the PDF font draws (%s)", (kind) => {
    // Word stores its checkbox symbols as private-use characters, which print as an empty box.
    expect(getTemplate(kind).blocks.map((b) => b.text).join("\n")).not.toMatch(/[\p{Co}\p{Cn}\p{Cf}\u00a0]/u);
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

describe("existing templates' text is unchanged", () => {
  const PINS: Record<string, { empty: string; signed: string }> = {
    "fisa_vizionare@2": { empty: "b5dd39c0296b2b1ac8f429c82bef1ed3e5c28b9398d1fd3b4446183be3ec1d54", signed: "ffb23fce10924509db45d238d016c33ad36e3a4e45de8fd4157bb21a57fdf1db" },
    "fisa_vizionare@1": { empty: "ee38193c2878b4837dde2dbdafd7671851d1cf95594ba87bf6511f98abc5d978", signed: "cb784183b90acba9884f0bc871eff39cead33af04e07e5c9cc596ef8415457eb" },
    "rezervare_vanzare@3": { empty: "cd695f621d7daa8f406f3fb61534eb7cd7ec7e52c0f9923e47d2e75c77d3d771", signed: "6e2b87752287031e8a2caf00757463d6fe83c5ab58ba0894f3a7e9cbf9f53dda" },
    "rezervare_inchiriere@2": { empty: "f20db6282cc9162976d609ed05c1e236a213495def1132a2ce22cd6f479da1da", signed: "a26917922023e107340728a5020d9d716a90ae2c63cc7e09208939a77aea5600" },
    "contract_inchiriere@1": { empty: "aae9cd77d998677d539fc553492535a5533d7827ec8a0aa00a248ab4db9e7fe3", signed: "77ad0b659a98cbdbe9492472ac2b1ffe1c2d6ea01bd7f7882bc65e34a7cd1809" },
    "contract_reprezentare@1": { empty: "ae5c0625576425fba382044e77428e84ffa3b8825b037566e352fcc628a69e40", signed: "86a7a4adbecd80a77a90118b68a12c429d68d4a65f623b87c79404126effb90c" },
    "oferta_cumparare@1": { empty: "8deecd896b6ee4c20a33b92aace448a46e23a3ccc945953f02d3b2e09acf9ef8", signed: "784699db69cfc054fed6420ffb71463b7ba593be3c6bd7230d0eaa1d0db431fa" },
    "rezervare_vanzare@2": { empty: "a46572aedeadcda89ee9d1bc720bcdc4d382ab80810182d5a2e018d523e03d47", signed: "1712392ed3bf99d315fafca1741ce41847f42094fa9c44de3037e2f968cffbda" },
  };
  function fixture(version: string, signed: boolean): DocData {
    const template = templateByVersion(version)!;
    const role = template.roles.includes("proprietar") ? "proprietar" : "client";
    const signer = Object.fromEntries(template.signerKeys.map((k) => [k, `val-${k}`])) as unknown as SignerFields;
    return {
      template,
      deal: Object.fromEntries(template.dealKeys.map((k) => [k, `deal-${k}`])),
      signers: signed ? { [role]: signer } : {},
    };
  }
  it.each(Object.keys(PINS))("%s", async (version) => {
    expect(await sha256Hex(canonicalText(fixture(version, false)))).toBe(PINS[version].empty);
    expect(await sha256Hex(canonicalText(fixture(version, true)))).toBe(PINS[version].signed);
  });
});

describe("contract_proprietar", () => {
  it("the contract text binds the file hash", () => {
    const d: DocData = { template: getTemplate("contract_proprietar"), deal: { fileSha256: "b".repeat(64), fileSize: "1000" }, signers: {} };
    expect(canonicalText(d)).toContain("b".repeat(64));
    expect(canonicalText(d)).toContain("Se completează de AGENȚIE");
    expect(canonicalText(d)).toContain("Se completează de PROPRIETAR");
  });

  it("a withheld agency says so in its own name", () => {
    const d: DocData = { template: getTemplate("contract_proprietar"), deal: { fileSha256: "b".repeat(64), fileSize: "1000" }, signers: {} };
    expect(renderBlocks(d, undefined, ["agentie"]).map((b) => b.text)).toContain("Date completate de AGENȚIE; apar în documentul final.");
  });

  it("the agency block names the company and the signer", () => {
    const d = filled("contract_proprietar");
    d.signers.agentie = { nume: "Vlad Nedelcu" } as SignerFields;
    expect(canonicalText(d)).toContain("AGENȚIE: SC TRIMBITASU COMEDY ESTATE SRL (Trîmbițașu Estate), reprezentată de Vlad Nedelcu.");
  });
});

describe("contract_reprezentare", () => {
  const NOTE = "nu este cazul";
  function contract(): DocData {
    const template = getTemplate("contract_reprezentare");
    return {
      template,
      deal: { ...Object.fromEntries(template.dealKeys.map((k) => [k, NOTE])), adresa: "Str. Florilor 1", pretOferta: "120.000 Euro", descriere: "3 camere\n72 mp" },
      signers: {
        proprietar: { nume: "Maria Ionescu", acordDate: "Da, sunt de acord", acordPromovare: "Nu, nu sunt de acord" } as SignerFields,
        agentie: { nume: "Vlad Nedelcu" } as SignerFields,
      },
    };
  }

  it("shows the owner the agency's details and bank account before the agency signs", () => {
    const d = contract();
    d.deal.contBancar = "RO00TEST";
    const text = canonicalText({ ...d, signers: { proprietar: d.signers.proprietar } });
    for (const s of ["TRIMBITASU COMEDY ESTATE S.R.L.", "CUI 47146976", "cont bancar RO00TEST", "Telefon contact 0730.928.310"]) expect(text).toContain(s);
    expect(text).toContain("Se completează de AGENȚIE");
  });

  it("prints the property data Vlad typed and the owner's name in both declarations", () => {
    const text = canonicalText(contract());
    expect(text).toContain("adresa poștală Str. Florilor 1");
    expect(text).toContain("la prețul de** 120.000 Euro");
    expect(text).toContain("3 camere\n72 mp");
    expect(text).toContain("4.1. Subsemnatul/Subsemnata/Subsemnații\nMaria Ionescu\ndeclar/ăm");
    expect(text).toContain("4.2. De asemenea, Subsemnatul/Subsemnata/Subsemnații\nMaria Ionescu\nînțelegem");
    expect(text).toContain("Prin Vlad Nedelcu");
  });

  it("prints each GDPR answer right after its question", () => {
    const text = canonicalText(contract());
    expect(text).toMatch(/pentru evaluare\.\nDa, sunt de acord\n/);
    expect(text).toMatch(/interesate de imobil\nNu, nu sunt de acord\n/);
  });

  it("no blank of the paper draft is left", () => {
    expect(canonicalText(contract())).not.toMatch(/_{3,}|\.{6,}|☐|\{/);
  });

  it("an unsigned owner's answers are not shown as given", () => {
    const d = contract();
    delete d.signers.proprietar;
    const text = canonicalText(d, "agentie");
    expect(text).not.toContain("sunt de acord\nVă");
    expect(text).toContain("Se completează de PROPRIETAR");
  });
});

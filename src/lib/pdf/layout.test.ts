import { describe, expect, it } from "vitest";
import { getTemplate, type DocData, type DocKind, type SignerFields } from "../documente";
import { layoutDocument, MARGIN_X, type Evidence, type PageLine } from "./layout";

const measure = (text: string, size: number) => 0.5 * size * [...text].length;
const PAGE_W = 595.28;
const HASH = "a".repeat(32) + "0123456789abcdef".repeat(2);

function data(kind: DocKind, nume = "Ștefan Țurcanu Ăîâ"): DocData {
  const template = getTemplate(kind);
  const signer = Object.fromEntries(template.signerKeys.map((k) => [k, "Text"])) as unknown as SignerFields;
  signer.nume = nume;
  return {
    template,
    deal: Object.fromEntries(template.dealKeys.map((k) => [k, "Valoare"])),
    signers: Object.fromEntries(template.roles.map((r) => [r, signer])),
  };
}

function evidence(d: DocData, signedAt = "2026-03-29T08:30:00Z"): Evidence {
  return {
    documentId: "doc-123",
    documentSha256: HASH,
    signers: d.template.roles.map((role) => ({
      role,
      nume: d.signers[role]!.nume,
      signedAt,
      telefon: "0712345678",
      ip: "203.0.113.7",
    })),
  };
}

const textOf = (lines: PageLine[]) => lines.map((l) => l.text).join("\n");

describe("layoutDocument", () => {
  it("while in progress: marks every page, lists unsigned signers and hides phone and IP", () => {
    const d = data("rezervare_vanzare");
    const ev = evidence(d);
    ev.inProgress = true;
    ev.signers = ev.signers.map((s) => (s.role === "client" ? { ...s, nume: "", signedAt: "", telefon: "", ip: "" } : s));
    const pages = layoutDocument({ ...d, signers: { proprietar: d.signers.proprietar } }, ev, measure, PAGE_W, ["proprietar"]);
    for (const p of pages) expect(p.find((l) => l.warn)?.text).toBe("ÎN CURS DE SEMNARE – nu este documentul final");
    const all = pages.map(textOf).join("\n");
    expect(all).toContain("CLIENT: nesemnat încă");
    expect(all).toContain("Date completate de PROPRIETAR; apar în documentul final.");
    expect(all).toContain("SHA-256 al textului complet: se calculează după ultima semnătură");
    expect(all).not.toContain("203.0.113.7");
    expect(all).not.toContain("0712345678");
    expect(pages.flat().filter((l) => l.image).map((l) => l.image!.role)).toEqual(["proprietar"]);
  });

  it("a complete document has no in-progress mark", () => {
    const d = data("rezervare_vanzare");
    expect(layoutDocument(d, evidence(d), measure, PAGE_W).flat().some((l) => l.warn)).toBe(false);
  });

  it("puts the evidence section with the document hash on the last page", () => {
    const d = data("rezervare_inchiriere");
    const pages = layoutDocument(d, evidence(d), measure, PAGE_W);
    expect(pages.length).toBeGreaterThan(1);
    const last = textOf(pages[pages.length - 1]);
    expect(last).toContain("Evidența semnării");
    expect(last).toContain(HASH);
    expect(last).toContain("doc-123");
    const all = pages.map(textOf).join("\n");
    expect(all.indexOf("Evidența semnării")).toBe(all.lastIndexOf("Evidența semnării"));
  });

  it("agency evidence line has no phone", () => {
    const d = data("rezervare_vanzare");
    const ev = evidence(d);
    ev.signers[0].telefon = "";
    const lines = textOf(layoutDocument(d, ev, measure, PAGE_W).flat()).split("\n");
    const empty = lines.find((l) => l.includes(`${ev.signers[0].nume}, semnat la`))!;
    expect(empty).toContain("(Europe/Bucharest), IP 203.0.113.7");
    expect(empty).not.toContain("telefon");
    expect(lines.some((l) => l.includes("telefon 0712345678"))).toBe(true);
  });
  it("prints signing times in Europe/Bucharest", () => {
    const d = data("fisa_vizionare");
    const summer = textOf(layoutDocument(d, evidence(d, "2026-03-29T08:30:00Z"), measure, PAGE_W).flat());
    expect(summer).toContain("29.03.2026, 11:30");
    const winter = textOf(layoutDocument(d, evidence(d, "2026-01-15T08:30:00Z"), measure, PAGE_W).flat());
    expect(winter).toContain("15.01.2026, 10:30");
  });

  it.each(["fisa_vizionare", "rezervare_vanzare", "rezervare_inchiriere", "contract_inchiriere", "contract_reprezentare", "oferta_cumparare"] as DocKind[])(
    "no line exceeds the page width (%s)",
    (kind) => {
      const d = data(kind);
      if (kind === "oferta_cumparare") d.signers.client!.mentiuni = "x".repeat(300);
      else d.deal[d.template.dealKeys[0]] = "x".repeat(300); // an unbreakable word
      for (const line of layoutDocument(d, evidence(d), measure, PAGE_W).flat()) {
        if (line.text) expect(line.x + measure(line.text, line.size)).toBeLessThanOrEqual(PAGE_W - MARGIN_X + 1e-6);
        expect(line.x).toBeGreaterThanOrEqual(MARGIN_X - 1e-6);
      }
    },
  );

  it("keeps Romanian diacritics unchanged", () => {
    const d = data("rezervare_vanzare", "Ștefan Țurcanu Ăîâ");
    d.deal[d.template.dealKeys[0]] = "șțăîâ ȘȚĂÎÂ";
    const all = textOf(layoutDocument(d, evidence(d), measure, PAGE_W).flat());
    expect(all).toContain("Ștefan Țurcanu Ăîâ");
    expect(all).toContain("șțăîâ ȘȚĂÎÂ");
  });

  it("lays out \\n as line breaks", () => {
    const d = data("fisa_vizionare");
    d.signers.client!.telefon = "0711111111";
    const lines = layoutDocument(d, evidence(d), measure, PAGE_W).flat().map((l) => l.text);
    expect(lines).toContain("Telefon: 0711111111");
    expect(lines.some((l) => l.includes("\n"))).toBe(false);
  });

  it.each(["fisa_vizionare", "rezervare_vanzare", "rezervare_inchiriere", "contract_inchiriere", "contract_reprezentare", "oferta_cumparare"] as DocKind[])(
    "reserves a signature image with name and date for every signer (%s)",
    (kind) => {
      const d = data(kind, "Ion Popescu");
      const lines = layoutDocument(d, evidence(d), measure, PAGE_W).flat();
      const images = lines.filter((l) => l.image);
      expect(images.map((l) => l.image!.role).sort()).toEqual([...d.template.roles].sort());
      const all = textOf(lines);
      expect(all).toContain("Ion Popescu");
      expect(all).toContain("Semnat electronic la 29.03.2026, 11:30");
    },
  );

  it("no page is empty and none ends on a heading", () => {
    const d = data("rezervare_inchiriere");
    for (const page of layoutDocument(d, evidence(d), measure, PAGE_W)) {
      expect(page.length).toBeGreaterThan(0);
      const last = page[page.length - 1];
      expect(last.bold && last.size >= 11).toBe(false);
    }
  });

  it("a heading followed by another heading does not end a page, wherever the page breaks", () => {
    const d = data("contract_reprezentare");
    for (let n = 0; n < 60; n++) {
      d.deal.descriere = Array(n + 1).fill("rând").join("\n");
      for (const page of layoutDocument(d, evidence(d), measure, PAGE_W)) {
        const last = page[page.length - 1];
        expect(last.bold && last.size >= 11, `${n}: ${last.text}`).toBe(false);
      }
    }
  });
});

import { describe, expect, it } from "vitest";
import { canonicalText } from "./canonical";
import { getTemplate, type SignerFields } from "./index";
import { dataAzi, signerFieldsSchema } from "./schema";

const offer = {
  nume: "Ion Popescu și Ana Popescu",
  adresa: "Str. Florilor 1, ap. 2, București",
  pret: "120000",
  moneda: "EUR",
  modalitatePlata: "20.000 cash\n100.000 credit ipotecar",
  imprumut: "",
  zileContract: "45",
  dataOferta: dataAzi(),
  bunuri: "",
  mentiuni: "",
  argumentare: "",
};
const schema = signerFieldsSchema("oferta_cumparare", "client");
const ok = (over: Record<string, string>) => schema.safeParse({ ...offer, ...over }).success;

describe("oferta_cumparare", () => {
  it("has only the buyer as signer and nothing for Vlad to fill in", () => {
    const t = getTemplate("oferta_cumparare");
    expect(t.roles).toEqual(["client"]);
    expect(t.dealKeys).toEqual([]);
  });

  it("prints the buyer's terms, and an empty optional field as not applicable", () => {
    const text = canonicalText({ template: getTemplate("oferta_cumparare"), deal: {}, signers: { client: schema.parse(offer) as unknown as SignerFields } });
    expect(text).toContain("Subsemnatul / Subsemnații, Ion Popescu și Ana Popescu,");
    expect(text).toContain("proprietatea situată la adresa: Str. Florilor 1, ap. 2, București,");
    expect(text).toContain("este de 120.000 EUR, în moneda EUR.");
    expect(text).toContain("20.000 cash\n100.000 credit ipotecar");
    expect(text).toContain(`cel mai târziu în 45 zile (depinde de formalități) de la data de azi, ${offer.dataOferta}.`);
    expect(text.match(/nu este cazul/g)).toHaveLength(4);
    expect(text).not.toMatch(/_{3,}|\{/);
  });

  it("parsing twice gives the same values, so the page and the Worker hash the same text", () => {
    const once = schema.parse(offer);
    expect(schema.parse(once)).toEqual(once);
  });

  it("needs name, address, price, currency, payment method and deadline", () => {
    for (const k of ["nume", "adresa", "pret", "moneda", "modalitatePlata", "zileContract", "dataOferta"]) expect(ok({ [k]: "" }), k).toBe(false);
  });

  it("takes whole prices, also above 99.999, and refuses decimals and zero", () => {
    for (const pret of ["950", "120000", "120.000", "1 250 000", "12.500.000"]) expect(ok({ pret }), pret).toBe(true);
    for (const pret of ["0", "120.00", "120,5", "1.2.3", "100 mii", "-5"]) expect(ok({ pret }), pret).toBe(false);
  });

  it("takes a deadline of 1 to 365 days and a known currency", () => {
    for (const zileContract of ["0", "366", "2,5", "o lună"]) expect(ok({ zileContract }), zileContract).toBe(false);
    expect(ok({ moneda: "RON" })).toBe(true);
    expect(ok({ moneda: "lei" })).toBe(false);
  });

  it("is dated today in Bucharest, give or take a day", () => {
    const day = 86400_000;
    expect(dataAzi(new Date("2026-12-31T22:30:00Z"))).toBe("01.01.2027");
    expect(ok({ dataOferta: dataAzi(new Date(Date.now() - day)) })).toBe(true);
    expect(ok({ dataOferta: dataAzi(new Date(Date.now() - 3 * day)) })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { inLitere, parseEuro, plataLaSemnare } from "./chirie";

describe("inLitere", () => {
  it.each([
    [1, "unu"],
    [12, "doisprezece"],
    [20, "douazeci"],
    [21, "douazeci si unu"],
    [100, "una suta"],
    [116, "una suta saisprezece"],
    [800, "opt sute"],
    [1600, "una mie sase sute"],
    [2400, "doua mii patru sute"],
    [12000, "douasprezece mii"],
    [60, "saizeci"],
    [21000, "douazeci si una de mii"],
    [22000, "douazeci si doua de mii"],
    [32500, "treizeci si doua de mii cinci sute"],
    [101000, "una suta una mii"],
    [112000, "una suta douasprezece mii"],
    [120000, "una suta douazeci de mii"],
    [200000, "doua sute de mii"],
  ])("%i is %s", (n, words) => {
    expect(inLitere(n)).toBe(words);
  });
});

describe("parseEuro", () => {
  it("reads whole euros, with or without thousands separators", () => {
    expect(parseEuro("800")).toBe(800);
    expect(parseEuro(" 1.200 ")).toBe(1200);
    expect(parseEuro("12 500")).toBe(12500);
  });
  it.each(["", "0", "800,50", "800.5", "800 Euro", "-5", "1.20", "100000"])("refuses %j", (s) => {
    expect(parseEuro(s)).toBeNull();
  });
});

describe("plataLaSemnare", () => {
  const of = (luniGarantie: number, ultimaLuna: boolean, chirie = "800") => plataLaSemnare({ chirie, luniGarantie, ultimaLuna })!;

  it("first month and one month of guarantee", () => {
    const r = of(1, false);
    expect(r.total).toBe(1600);
    expect(r.deal).toEqual({
      chirie: "800",
      chirieLitere: "opt sute",
      plataLaSemnare:
        "suma de 800 Euro, reprezentand chiria pentru prima luna, plus 800 Euro, reprezentand garantia (echivalentul unei luni de chirie), respectiv un total de 1.600 (una mie sase sute) Euro, plata fiind efectuata in Euro.",
    });
  });

  it("two months of guarantee", () => {
    const r = of(2, false);
    expect(r.total).toBe(2400);
    expect(r.deal.plataLaSemnare).toContain("plus 1.600 Euro, reprezentand garantia (echivalentul a 2 luni de chirie), respectiv un total de 2.400");
    expect(r.deal.plataLaSemnare).not.toContain("ultima luna");
  });

  it("the last month in advance is a separate sum, not guarantee", () => {
    const r = of(1, true);
    expect(r.total).toBe(2400);
    expect(r.deal.plataLaSemnare).toContain("plus 800 Euro, reprezentand chiria pentru ultima luna, platita in avans, respectiv un total de 2.400 (doua mii patru sute) Euro");
    expect(r.deal.plataLaSemnare).toContain("nu face parte din garantie");
  });

  it("takes the portfolio's rent format", () => {
    expect(of(1, false, "1.200").total).toBe(2400);
    expect(of(1, false, "1200").deal.chirie).toBe("1.200");
  });

  it("has no clause without a valid rent", () => {
    expect(plataLaSemnare({ chirie: "800,50", luniGarantie: 1, ultimaLuna: false })).toBeNull();
  });
});

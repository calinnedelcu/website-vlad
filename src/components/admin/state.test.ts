import { describe, expect, it } from "vitest";
import { ApiError } from "../../lib/api";
import type { DocSummary, RequestRow } from "../../lib/documente/api-types";
import { getTemplate } from "../../lib/documente";
import {
  dealLabel,
  docBadges,
  filterDocs,
  filterRequests,
  ignoreMissing,
  kindForRequest,
  matches,
  prefillDeal,
  propertiesForKind,
  type PickerProperty,
} from "./state";

const doc = (over: Partial<DocSummary> = {}): DocSummary => ({
  id: "d1",
  kind: "rezervare_vanzare",
  status: "trimis",
  propertySlug: "p",
  propertyTitle: "Apartament Cișmigiu",
  createdAt: "2026-01-01T00:00:00Z",
  clientName: "Ștefan Țiriac",
  signers: [
    { role: "proprietar", state: "unused" },
    { role: "client", state: "unused" },
  ],
  ...over,
});

describe("matches", () => {
  it("ignores case and diacritics, both ways", () => {
    expect(matches("stefan", "Ștefan Țiriac")).toBe(true);
    expect(matches("ȘTEFAN", "stefan")).toBe(true);
    expect(matches("  ", "x")).toBe(true);
    expect(matches("zzz", "Ștefan", null, undefined)).toBe(false);
  });
});

describe("docBadges", () => {
  it("names who the document waits for", () => {
    expect(docBadges(doc()).map((b) => b.label)).toEqual(["Așteaptă proprietarul", "Așteaptă clientul"]);
    const half = doc({ status: "partial", signers: [{ role: "proprietar", state: "signed" }, { role: "client", state: "unused" }] });
    expect(docBadges(half).map((b) => b.label)).toEqual(["Așteaptă clientul"]);
  });
  it("shows Semnat and Anulat on their own", () => {
    expect(docBadges(doc({ status: "semnat" })).map((b) => b.label)).toEqual(["Semnat"]);
    expect(docBadges(doc({ status: "anulat" })).map((b) => b.label)).toEqual(["Anulat"]);
  });
});

describe("filters", () => {
  const rq = { id: "r", propertyTitle: "Garsonieră Floreasca", name: "Ion Popescu", phone: "0712", email: "a@b.ro" } as RequestRow;
  it("filters documents by client or property", () => {
    expect(filterDocs([doc()], "tiriac")).toHaveLength(1);
    expect(filterDocs([doc()], "cismigiu")).toHaveLength(1);
    expect(filterDocs([doc()], "floreasca")).toHaveLength(0);
    expect(filterDocs([doc({ clientName: null })], "x")).toHaveLength(0);
  });
  it("filters requests by name or property", () => {
    expect(filterRequests([rq], "popescu")).toHaveLength(1);
    expect(filterRequests([rq], "garsoniera")).toHaveLength(1);
    expect(filterRequests([rq], "cismigiu")).toHaveLength(0);
  });
});

describe("property picker", () => {
  const list: PickerProperty[] = [
    { slug: "a", status: "disponibil", title: "A", deal: "vanzare", price: { amount: 250000, currency: "EUR" } },
    { slug: "b", status: "disponibil", title: "B", deal: "inchiriere", price: { amount: 900, currency: "EUR", period: "luna" } },
    { slug: "c", status: "disponibil", title: "C", deal: "vanzare", price: { amount: 0, currency: "EUR", onRequest: true } },
  ];
  it("offers only active properties (available or reserved), never sold or rented", () => {
    const mixed: PickerProperty[] = [
      { ...list[0], slug: "disp" },
      { ...list[0], slug: "rez", status: "rezervat" },
      { ...list[0], slug: "vand", status: "vandut" },
      { ...list[1], slug: "inch", status: "inchiriat" },
    ];
    expect(propertiesForKind("fisa_vizionare", mixed).map((p) => p.slug)).toEqual(["disp", "rez"]);
    expect(propertiesForKind("rezervare_vanzare", mixed).map((p) => p.slug)).toEqual(["disp", "rez"]);
    expect(propertiesForKind("rezervare_inchiriere", mixed)).toEqual([]);
  });
  it("offers sales for a sale reservation, rentals for a rental, all for a viewing sheet", () => {
    expect(propertiesForKind("rezervare_vanzare", list).map((p) => p.slug)).toEqual(["a", "c"]);
    expect(propertiesForKind("rezervare_inchiriere", list).map((p) => p.slug)).toEqual(["b"]);
    expect(propertiesForKind("fisa_vizionare", list)).toHaveLength(3);
  });
  it("contracts offer every active property", () => {
    const mixed: PickerProperty[] = [...list, { ...list[0], slug: "vand", status: "vandut" }];
    expect(propertiesForKind("contract_proprietar", mixed).map((p) => p.slug)).toEqual(["a", "b", "c"]);
    expect(prefillDeal("contract_proprietar", list[0])).toEqual({});
  });
  it("pre-fills price or rent from the portfolio, nothing when on request or free text", () => {
    expect(prefillDeal("rezervare_vanzare", list[0])).toEqual({ pret: "250.000" });
    expect(prefillDeal("rezervare_inchiriere", list[1])).toEqual({ chirie: "900" });
    expect(prefillDeal("rezervare_vanzare", list[2])).toEqual({});
    expect(prefillDeal("fisa_vizionare", list[0])).toEqual({});
    expect(prefillDeal("rezervare_vanzare", null)).toEqual({});
  });
  it("a rental contract offers rentals and takes the rent from the portfolio", () => {
    expect(propertiesForKind("contract_inchiriere", list).map((p) => p.slug)).toEqual(["b"]);
    expect(prefillDeal("contract_inchiriere", list[1])).toEqual({ chirie: "900" });
  });
  it("every rental contract field has a label", () => {
    for (const k of getTemplate("contract_inchiriere").dealKeys) expect(dealLabel(k)).not.toBe(k);
  });
  it("maps a request to a kind from its type and the property's deal", () => {
    expect(kindForRequest("vizionare", "vanzare")).toBe("fisa_vizionare");
    expect(kindForRequest("rezervare", "vanzare")).toBe("rezervare_vanzare");
    expect(kindForRequest("rezervare", "inchiriere")).toBe("rezervare_inchiriere");
    expect(kindForRequest("rezervare", undefined)).toBe("rezervare_vanzare");
  });
});

describe("ignoreMissing", () => {
  it("swallows a 404 and rethrows everything else", () => {
    expect(() => ignoreMissing(new ApiError(404, "not_found", "x"))).not.toThrow();
    const other = new ApiError(500, "internal", "x");
    expect(() => ignoreMissing(other)).toThrow(other);
    expect(() => ignoreMissing(new Error("net"))).toThrow("net");
  });
});

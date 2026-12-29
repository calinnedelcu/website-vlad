import { describe, expect, it } from "vitest";
import { ApiError } from "../../lib/api";
import type { DocSummary, RequestRow } from "../../lib/documente/api-types";
import { getTemplate } from "../../lib/documente";
import type { CollectionSummary } from "../../lib/colectare";
import {
  board,
  dealForKind,
  dealForProperty,
  dealLabel,
  docBadges,
  filterDocs,
  filterRequests,
  inFilter,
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
    { slug: "a", status: "disponibil", title: "A", kind: "apartament", specs: { surface: 72, rooms: 3 }, deal: "vanzare", price: { amount: 250000, currency: "EUR" } },
    { slug: "b", status: "disponibil", title: "B", kind: "birouri", specs: { surface: 40 }, deal: "inchiriere", price: { amount: 900, currency: "EUR", period: "luna" } },
    { slug: "c", status: "disponibil", title: "C", kind: "teren", specs: { surface: 26620 }, deal: "vanzare", price: { amount: 0, currency: "EUR", onRequest: true } },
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
  it("a purchase offer takes sales only and leaves the terms to the buyer", () => {
    expect(propertiesForKind("oferta_cumparare", list).map((p) => p.slug)).toEqual(["a", "c"]);
    expect(prefillDeal("oferta_cumparare", list[0])).toEqual({});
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
  it("every rental and representation contract field has a label", () => {
    for (const kind of ["contract_inchiriere", "contract_reprezentare"] as const) {
      for (const k of getTemplate(kind).dealKeys) expect(dealLabel(k)).not.toBe(k);
    }
  });
  it("maps a request to a kind from its type and the property's deal", () => {
    expect(kindForRequest("vizionare", "vanzare")).toBe("fisa_vizionare");
    expect(kindForRequest("rezervare", "vanzare")).toBe("rezervare_vanzare");
    expect(kindForRequest("rezervare", "inchiriere")).toBe("rezervare_inchiriere");
    expect(kindForRequest("rezervare", undefined)).toBe("rezervare_vanzare");
  });
});

describe("representation contract", () => {
  const flat: PickerProperty = {
    slug: "a",
    status: "disponibil",
    title: "A",
    kind: "penthouse",
    deal: "vanzare",
    price: { amount: 250000, currency: "EUR" },
    specs: { surface: 72.5, land: 1200, rooms: 3, baths: 2, floor: "2 / 5", year: 1985, parking: 1 },
  };
  const secret: PickerProperty = { ...flat, slug: "s", kind: "teren", price: { ...flat.price, onRequest: true }, specs: { surface: 0, land: 26620 } };
  const kind = "contract_reprezentare";

  it("offers every active property", () => {
    const list = [flat, { ...flat, slug: "r", deal: "inchiriere" as const }, { ...flat, slug: "v", status: "vandut" as const }];
    expect(propertiesForKind(kind, list).map((p) => p.slug)).toEqual(["a", "r"]);
  });
  it("takes the contract type, price, property type and description from the portfolio", () => {
    expect(prefillDeal(kind, flat)).toEqual({
      tipContract: "vânzare",
      pretOferta: "250.000 Euro",
      tipImobil: "apartament",
      descriere: "Suprafață: 72,5 mp\nTeren: 1200 mp\nCamere: 3\nBăi: 2\nEtaj: 2 / 5\nAn construcție: 1985\nLocuri de parcare: 1",
    });
    const rent = prefillDeal(kind, { ...flat, deal: "inchiriere", price: { amount: 900, currency: "EUR", period: "luna" } });
    expect(rent).toMatchObject({ tipContract: "închiriere", pretOferta: "900 Euro pe lună" });
    expect(prefillDeal(kind, null)).toEqual({});
  });
  it("without a public price still fills the rest, and skips a spec that is 0", () => {
    expect(prefillDeal(kind, secret)).toEqual({ tipContract: "vânzare", tipImobil: "teren", descriere: "Teren: 26.620 mp" });
    expect(prefillDeal(kind, { ...secret, specs: { surface: 0 } })).not.toHaveProperty("descriere");
  });
  it("maps every property kind to the contract's wording", () => {
    const type = (k: PickerProperty["kind"]) => prefillDeal(kind, { ...flat, kind: k }).tipImobil;
    expect(type("apartament")).toBe("apartament");
    for (const k of ["casa", "vila", "hala"] as const) expect(type(k)).toBe("teren + construcții");
    expect(type("birouri")).toBe("birouri");
    expect(type("spatiu comercial")).toBe("spațiu comercial");
  });

  it("leaving a property drops everything about it and its owner, and keeps the contract's number, date and account", () => {
    const own = { nrContract: "12", dataContract: "22.12.2026", contBancar: "RO1" };
    const deal = { ...Object.fromEntries(getTemplate(kind).dealKeys.map((k) => [k, "A"])), ...own };
    const rest = { ...dealForKind("fisa_vizionare", kind, {}, null), ...own };
    expect(dealForProperty(kind, deal, secret, true)).toEqual({ ...rest, ...prefillDeal(kind, secret) });
    expect(dealForProperty(kind, deal, null, true)).toEqual(rest);
  });
  it("picking the first property keeps what Vlad already typed", () => {
    expect(dealForProperty(kind, { adresa: "Str. A 1", vicii: "igrasie" }, flat, false)).toEqual({ ...prefillDeal(kind, flat), adresa: "Str. A 1", vicii: "igrasie" });
  });
  it("the reservations keep the earlier price when the new property has none", () => {
    expect(dealForProperty("rezervare_vanzare", { pret: "1", adresa: "x" }, flat, true)).toEqual({ pret: "250.000", adresa: "x" });
    expect(dealForProperty("rezervare_vanzare", { pret: "1" }, secret, true)).toEqual({ pret: "1" });
    expect(dealForProperty("rezervare_vanzare", { pret: "1" }, null, true)).toEqual({ pret: "1" });
  });

  it("an address or registry number typed under another kind does not follow into it", () => {
    const typed = { nrContract: "12", adresa: "Str. A 1", nrCF: "1", nrCadastru: "2" };
    const sale = dealForProperty("rezervare_vanzare", typed, secret, true);
    const repr = dealForKind("rezervare_vanzare", kind, sale, secret);
    expect(repr.nrContract).toBe("12");
    for (const k of ["adresa", "nrCF", "nrCadastru"]) expect(repr).not.toHaveProperty(k);
  });
  it("leaves the beneficial owner for Vlad to state", () => {
    expect(dealForKind("fisa_vizionare", kind, {}, null)).not.toHaveProperty("beneficiarReal");
  });

  it("starts with its defaults, and no default leaks into another kind", () => {
    const rental = dealForKind("rezervare_vanzare", "contract_inchiriere", {}, null);
    expect(rental).toEqual({ durataLuni: "12", ziuaPlatii: "15", persoaneMax: "2" });
    const repr = dealForKind("contract_inchiriere", kind, { ...rental, adresa: "Str. A 1", chirie: "900" }, flat);
    expect(repr).toEqual({
      calitate: "proprietar",
      adresaCorespondenta: "aceeași cu adresa de domiciliu",
      altiClienti: "nu este cazul",
      persoaneReprezentate: "nu este cazul",
      alteDateCadastrale: "nu este cazul",
      modificari: "nu este cazul",
      contBancar: "cel indicat pe factură",
      ...prefillDeal(kind, flat),
    });
    expect(dealForKind(kind, "rezervare_vanzare", { ...repr, adresa: "Str. A 1" }, flat)).toEqual({ adresa: "Str. A 1", pret: "250.000" });
  });
  it("every default belongs to the kind's own fields", () => {
    for (const k of ["contract_inchiriere", kind] as const) {
      const keys = getTemplate(k).dealKeys;
      for (const d of Object.keys(dealForKind("fisa_vizionare", k, {}, null))) expect(keys).toContain(d);
    }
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

describe("board", () => {
  const S = (...a: ["client" | "proprietar" | "agentie", boolean][]) => a.map(([role, signed]) => ({ role, state: signed ? ("signed" as const) : ("unused" as const) }));
  const ids = (l: { id: string }[]) => l.map((x) => x.id);
  const rq = (id: string, status: RequestRow["status"]) => ({ id, status }) as RequestRow;
  const papers = (id: string, received: number) => ({ id, items: ["a", "b"], received }) as CollectionSummary;

  it("asks Vlad to sign only when the agency is the last one missing", () => {
    const b = board(
      [],
      [
        doc({ id: "mine", kind: "contract_reprezentare", status: "partial", signers: S(["proprietar", true], ["agentie", false]) }),
        doc({ id: "both", kind: "contract_reprezentare", signers: S(["proprietar", false], ["agentie", false]) }),
        doc({ id: "owner", kind: "contract_proprietar", status: "partial", signers: S(["proprietar", false], ["agentie", true]) }),
      ],
      [],
    );
    expect(ids(b.toSign)).toEqual(["mine"]);
    expect(ids(b.waitingDocs)).toEqual(["both", "owner"]);
  });
  it("leaves signed and cancelled documents out", () => {
    const b = board([], [doc({ status: "semnat", signers: S(["client", true]) }), doc({ status: "anulat", signers: S(["proprietar", true], ["agentie", false]) })], []);
    expect(b.toSign).toEqual([]);
    expect(b.waitingDocs).toEqual([]);
  });
  it("keeps only new requests and incomplete papers", () => {
    const b = board([rq("n", "nou"), rq("p", "preluat"), rq("r", "respins")], [], [papers("none", 0), papers("half", 1), papers("all", 2)]);
    expect(ids(b.newRequests)).toEqual(["n"]);
    expect(ids(b.waitingPapers)).toEqual(["none", "half"]);
  });
});

describe("inFilter", () => {
  it("puts every document kind under exactly one filter besides Toate", () => {
    const kinds = ["rezervare_vanzare", "rezervare_inchiriere", "contract_inchiriere", "contract_reprezentare", "fisa_vizionare", "contract_proprietar", "oferta_cumparare"] as const;
    const filters = ["oferte", "rezervari", "inchirieri", "reprezentare", "proprietari", "vizionari", "cereri", "acte"] as const;
    for (const k of kinds) {
      expect(inFilter("toate", k)).toBe(true);
      expect(filters.filter((f) => inFilter(f, k))).toHaveLength(1);
    }
    expect(inFilter("rezervari", "rezervare_inchiriere")).toBe(true);
    expect(inFilter("inchirieri", "contract_inchiriere")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { getTemplate } from "./index";
import { dealFieldsSchema, requestInputSchema, signerFieldsSchema } from "./schema";

const client = {
  nume: "Ion Popescu",
  cnp: "1900517123453",
  actIdentitate: "RX 123456",
  cetatenie: "română",
  domiciliu: "București, Str. Exemplu 1",
  telefon: "+40 722 123 456",
  email: "ion@example.com",
};

const request = {
  kind: "vizionare",
  propertySlug: "apartament-2-camere",
  propertyTitle: "Apartament 2 camere",
  nume: "Ion Popescu",
  telefon: "0722123456",
  email: "ion@example.com",
  consent: true,
  turnstileToken: "tok",
  website: "",
};

const without = (o: Record<string, string>, key: string): Record<string, string> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
/** The viewing sheet: CNP and ID like the reservations, without address or citizenship. */
const viewer: Record<string, string> = { nume: "Ion Popescu", cnp: client.cnp, actIdentitate: client.actIdentitate, telefon: "+40 722 123 456", email: "ion@example.com" };

describe("signerFieldsSchema", () => {
  it("accepts a valid client", () => {
    expect(signerFieldsSchema("rezervare_vanzare").safeParse(client).success).toBe(true);
  });

  it("the sale reservation asks for CNP and ID instead of the birthdate", () => {
    const s = signerFieldsSchema("rezervare_vanzare");
    expect(s.safeParse({ ...client, dataNasterii: "1990-05-17" }).success).toBe(false);
    expect(s.safeParse(without(client, "cnp")).success).toBe(false);
    expect(s.safeParse(without(client, "actIdentitate")).success).toBe(false);
  });

  it("the rental reservation asks for CNP and ID too", () => {
    const s = signerFieldsSchema("rezervare_inchiriere");
    expect(s.safeParse(client).success).toBe(true);
    expect(s.safeParse({ ...client, dataNasterii: "1990-05-17" }).success).toBe(false);
    expect(s.safeParse(without(client, "cnp")).success).toBe(false);
  });

  it("accepts only CNPs with a correct check digit and a real month and day", () => {
    const ok = (cnp: string) => signerFieldsSchema("rezervare_vanzare").safeParse({ ...client, cnp }).success;
    for (const c of ["1900517123453", "2981231400231", "7000101123450", " 1900517123453 "]) expect(ok(c), c).toBe(true);
    for (const c of ["1900517123454", "190051712345", "19005171234531", "0900517123453", "1901317123459", "1900500123453", "abcdefghijklm", ""]) {
      expect(ok(c), c).toBe(false);
    }
  });

  it("accepts an ID series and number, upper-cased", () => {
    const s = signerFieldsSchema("rezervare_vanzare");
    expect(s.parse({ ...client, actIdentitate: "rx  123456" }).actIdentitate).toBe("RX 123456");
    expect(s.safeParse({ ...client, actIdentitate: "AB123456" }).success).toBe(true);
    for (const a of ["", "12", "RX 123456 !", "R".repeat(21)]) expect(s.safeParse({ ...client, actIdentitate: a }).success, a).toBe(false);
  });

  it("normalizes cedilla to comma-below", () => {
    const r = signerFieldsSchema("rezervare_vanzare").parse({ ...client, nume: "Ştefan Ţurcanu" });
    expect(r.nume).toBe("Ștefan Țurcanu");
  });

  it("accepts only phone numbers that can exist", () => {
    const ok = (telefon: string) => signerFieldsSchema("rezervare_vanzare").safeParse({ ...client, telefon }).success;
    for (const t of [
      "0722 123 456",
      "0722123456",
      "0712.345.678",
      "0722-123-456",
      "+40 722 123 456",
      "0040722123456",
      "+40 (0)722 123 456",
      "021 123 4567",
      "0364 123 456",
      "+49 30 1234567",
      "+1 212 555 0199",
    ])
      expect(ok(t), t).toBe(true);
    for (const t of [
      "123456789",
      "0000000000",
      "0722 123 45",
      "07221234567",
      "0612345678",
      "0702123456",
      "+40 722 123",
      "+40 612 345 678",
      "+0722123456",
      "+49 123",
      "07221234a6",
    ])
      expect(ok(t), t).toBe(false);
  });

  it("validates phone, email and name length", () => {
    const s = signerFieldsSchema("rezervare_vanzare");
    expect(s.safeParse({ ...client, telefon: "12345" }).success).toBe(false);
    expect(s.safeParse({ ...client, telefon: "07221234a6" }).success).toBe(false);
    expect(s.safeParse({ ...client, email: "nu-este-email" }).success).toBe(false);
    expect(s.safeParse({ ...client, nume: "Io" }).success).toBe(false);
    expect(s.safeParse({ ...client, nume: "a".repeat(121) }).success).toBe(false);
    expect(s.safeParse({ ...client, domiciliu: "a".repeat(301) }).success).toBe(false);
  });

  it("the viewing sheet asks for CNP and ID instead of the birthdate", () => {
    const s = signerFieldsSchema("fisa_vizionare");
    const sheet = viewer;
    expect(s.safeParse(sheet).success).toBe(true);
    expect(s.safeParse(without(sheet, "cnp")).success).toBe(false);
    expect(s.safeParse(without(sheet, "actIdentitate")).success).toBe(false);
    expect(s.safeParse({ ...sheet, dataNasterii: "1990-05-17" }).success).toBe(false);
  });

  it("requires only the kind's keys and rejects unknown ones", () => {
    const viz = signerFieldsSchema("fisa_vizionare");
    const minimal = viewer;
    expect(viz.safeParse(minimal).success).toBe(true);
    expect(viz.safeParse({ ...minimal, sursa: "Facebook" }).success).toBe(true);
    expect(viz.safeParse({ ...minimal, domiciliu: "Str. X 1" }).success).toBe(false);
    expect(signerFieldsSchema("rezervare_vanzare").safeParse(minimal).success).toBe(false);
    expect(signerFieldsSchema("rezervare_vanzare").safeParse({ ...client, sursa: "x" }).success).toBe(false);
  });
});

describe("dealFieldsSchema", () => {
  it("accepts the kind's keys and strips spaces from iban", () => {
    const r = dealFieldsSchema("rezervare_vanzare").parse({
      adresa: "Str. Exemplu 1",
      pret: "100000",
      iban: "RO49 AAAA 1B31 0075 9384 0000",
    });
    expect(r.iban).toBe("RO49AAAA1B31007593840000");
  });

  it("rejects a bad iban", () => {
    expect(dealFieldsSchema("rezervare_vanzare").safeParse({ iban: "RO49 AAAA" }).success).toBe(false);
  });

  it("rejects keys that belong to another kind and long values", () => {
    expect(dealFieldsSchema("fisa_vizionare").safeParse({ adresa: "x" }).success).toBe(true);
    expect(dealFieldsSchema("fisa_vizionare").safeParse({ pret: "1" }).success).toBe(false);
    expect(dealFieldsSchema("rezervare_inchiriere").safeParse({ chirie: "1" }).success).toBe(true);
    expect(dealFieldsSchema("rezervare_vanzare").safeParse({ adresa: "a".repeat(301) }).success).toBe(false);
  });

  it("normalizes text", () => {
    expect(dealFieldsSchema("rezervare_vanzare").parse({ banca: "Banca Ţiriac" }).banca).toBe("Banca Țiriac");
  });
});

describe("requestInputSchema", () => {
  it("accepts a valid request", () => {
    expect(requestInputSchema.safeParse(request).success).toBe(true);
    expect(requestInputSchema.safeParse({ ...request, kind: "rezervare", mesaj: "Salut" }).success).toBe(true);
  });

  it("rejects a filled honeypot", () => {
    expect(requestInputSchema.safeParse({ ...request, website: "http://spam" }).success).toBe(false);
  });

  it("rejects consent false or missing", () => {
    expect(requestInputSchema.safeParse({ ...request, consent: false }).success).toBe(false);
    const { consent, ...rest } = request;
    void consent;
    expect(requestInputSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects a long message, bad kind and empty turnstile token", () => {
    expect(requestInputSchema.safeParse({ ...request, mesaj: "a".repeat(1001) }).success).toBe(false);
    expect(requestInputSchema.safeParse({ ...request, kind: "altceva" }).success).toBe(false);
    expect(requestInputSchema.safeParse({ ...request, turnstileToken: "" }).success).toBe(false);
  });

  it("normalizes names", () => {
    expect(requestInputSchema.parse({ ...request, nume: "Ştefan Popa" }).nume).toBe("Ștefan Popa");
  });
});

describe("contract_proprietar schemas", () => {
  it("contract deal fields need a real hash and a size up to 5 MB", () => {
    const s = dealFieldsSchema("contract_proprietar");
    expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "5242880" }).success).toBe(true);
    expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "5242881" }).success).toBe(false);
    expect(s.safeParse({ fileSha256: "A".repeat(64), fileSize: "10" }).success).toBe(false);
    expect(s.safeParse({ fileSize: "10" }).success).toBe(false);
    expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "0" }).success).toBe(false);
  });

  it("the agency signs with a name only", () => {
    expect(signerFieldsSchema("contract_proprietar", "agentie").safeParse({ nume: "Vlad Nedelcu" }).success).toBe(true);
    expect(signerFieldsSchema("contract_proprietar", "agentie").safeParse({ nume: "Vlad Nedelcu", telefon: "0712345678" }).success).toBe(false);
    expect(signerFieldsSchema("contract_proprietar", "proprietar").safeParse({ nume: "Vlad Nedelcu" }).success).toBe(false);
  });
});

describe("contract_inchiriere schema", () => {
  const full = {
    ...Object.fromEntries(getTemplate("contract_inchiriere").dealKeys.map((k) => [k, "x"])),
    chirie: "3.200",
    durataLuni: "12",
    ziuaPlatii: "15",
    persoaneMax: "2",
  };
  it("requires every field but the contract number, and takes a long payment clause", () => {
    const s = dealFieldsSchema("contract_inchiriere");
    expect(s.safeParse({ ...full, nrContract: "", plataLaSemnare: "x".repeat(900) }).success).toBe(true);
    expect(s.safeParse({ ...full, chirie: "" }).success).toBe(false);
    expect(s.safeParse({ ...full, dataIncepere: undefined }).success).toBe(false);
    expect(s.safeParse({ ...full, luniGarantie: "1" }).success).toBe(false);
  });

  it("takes only numbers where the contract already says luni, a fiecarei luni and persoane", () => {
    const s = dealFieldsSchema("contract_inchiriere");
    for (const bad of [{ durataLuni: "12 luni" }, { durataLuni: "0" }, { ziuaPlatii: "32" }, { ziuaPlatii: "15 ale lunii" }, { persoaneMax: "doua" }, { chirie: "abc" }]) {
      expect(s.safeParse({ ...full, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
    expect(s.safeParse({ ...full, durataLuni: " 24 ", ziuaPlatii: "31" }).success).toBe(true);
  });
});

describe("contract_reprezentare schemas", () => {
  const deal = { ...Object.fromEntries(getTemplate("contract_reprezentare").dealKeys.map((k) => [k, "x"])), comisionFix: "1.500" };
  it("requires every field but the contract number, so no blank is signed", () => {
    const s = dealFieldsSchema("contract_reprezentare");
    expect(s.safeParse(deal).success).toBe(true);
    expect(s.safeParse({ ...deal, nrContract: "" }).success).toBe(true);
    for (const k of getTemplate("contract_reprezentare").dealKeys.filter((k) => k !== "nrContract")) {
      expect(s.safeParse({ ...deal, [k]: " " }).success, k).toBe(false);
    }
  });
  it("takes a long description, defects and changes, and a fixed commission in whole euros", () => {
    const s = dealFieldsSchema("contract_reprezentare");
    expect(s.safeParse({ ...deal, descriere: "x".repeat(2000), vicii: "x".repeat(1000), modificari: "x".repeat(3000) }).success).toBe(true);
    expect(s.safeParse({ ...deal, descriere: "x".repeat(2001) }).success).toBe(false);
    expect(s.safeParse({ ...deal, adresa: "x".repeat(301) }).success).toBe(false);
    expect(s.safeParse({ ...deal, comisionFix: "4%" }).success).toBe(false);
  });
  it("the owner must answer both GDPR questions, with yes or no", () => {
    const s = signerFieldsSchema("contract_reprezentare", "proprietar");
    const owner = { nume: "Maria Ionescu", cnp: "2850101410017", actIdentitate: "RX 123456", cetatenie: "română", domiciliu: "București", telefon: "0712345678", email: "m@x.ro" };
    const cnpOk = signerFieldsSchema("contract_reprezentare", "proprietar").partial();
    expect(cnpOk.safeParse({ acordDate: "Da, sunt de acord", acordPromovare: "Nu, nu sunt de acord" }).success).toBe(true);
    expect(cnpOk.safeParse({ acordDate: "poate" }).success).toBe(false);
    const missing = s.safeParse(owner);
    expect(missing.success).toBe(false);
    const paths = missing.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["acordDate", "acordPromovare"]));
  });
  it("the agency signs with a name only", () => {
    expect(signerFieldsSchema("contract_reprezentare", "agentie").safeParse({ nume: "Vlad Nedelcu" }).success).toBe(true);
  });
});

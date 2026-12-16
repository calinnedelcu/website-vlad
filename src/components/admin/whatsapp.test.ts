import { describe, expect, it } from "vitest";
import { signerUrl, whatsappLink, whatsappMessage } from "./whatsapp";

describe("whatsappLink", () => {
  it("keeps only the digits of the phone", () => {
    expect(whatsappLink("+40 750 467 866", "a b")).toBe("https://wa.me/40750467866?text=a%20b");
  });
  it("opens the contact picker when there is no phone", () => {
    expect(whatsappLink(undefined, "a b")).toBe("https://wa.me/?text=a%20b");
    expect(whatsappLink("", "a b")).toBe("https://wa.me/?text=a%20b");
    expect(whatsappLink("  - ", "a b")).toBe("https://wa.me/?text=a%20b");
  });
  it("turns a national number into an international one", () => {
    expect(whatsappLink("0750 467 866", "x")).toBe("https://wa.me/40750467866?text=x");
    expect(whatsappLink("0040 750 467 866", "x")).toBe("https://wa.me/40750467866?text=x");
  });
  it("encodes diacritics and punctuation", () => {
    expect(whatsappLink(undefined, "Bună ziua! a&b")).toBe("https://wa.me/?text=Bun%C4%83%20ziua!%20a%26b");
  });
});

describe("signerUrl / whatsappMessage", () => {
  it("builds the signing link on the document's own page, so WhatsApp shows its name", () => {
    expect(signerUrl("abc-DEF_1", "fisa_vizionare")).toBe("https://vlad-nedelcu.ro/semneaza/fisa-vizionare/?t=abc-DEF_1");
    expect(signerUrl("x", "rezervare_inchiriere")).toBe("https://vlad-nedelcu.ro/semneaza/rezervare-inchiriere/?t=x");
  });
  it("names only the document type, with the pronoun and participle that agree with it", () => {
    expect(whatsappMessage("fisa_vizionare", "https://x/y")).toBe("Bună ziua! Fișa de vizionare o puteți completa și semna aici: https://x/y");
    expect(whatsappMessage("rezervare_vanzare", "L")).toBe("Bună ziua! Rezervare vânzare o puteți completa și semna aici: L");
    expect(whatsappMessage("rezervare_inchiriere", "L")).toBe("Bună ziua! Rezervare închiriere o puteți completa și semna aici: L");
    expect(whatsappMessage("contract_proprietar", "L")).toBe("Bună ziua! Contract proprietar îl puteți completa și semna aici: L");
  });
  it("offers the signed copy for download", () => {
    expect(whatsappMessage("rezervare_vanzare", "L", true)).toBe("Bună ziua! Rezervare vânzare semnată o puteți descărca aici: L");
    expect(whatsappMessage("contract_proprietar", "L", true)).toBe("Bună ziua! Contract proprietar semnat îl puteți descărca aici: L");
  });
});

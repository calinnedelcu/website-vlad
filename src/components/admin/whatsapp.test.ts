import { describe, expect, it } from "vitest";
import { signerUrl, uploadMessage, uploadUrl, whatsappLink, whatsappMessage } from "./whatsapp";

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

describe("link for papers", () => {
  it("has its own page and message", () => {
    expect(uploadUrl("abc")).toBe("https://vlad-nedelcu.ro/trimite-acte/?t=abc");
    expect(uploadMessage("L")).toBe("Bună ziua! Documentele pentru proprietate le puteți trimite aici, direct din telefon: L");
  });
});

describe("signerUrl / whatsappMessage", () => {
  it("builds the signing link on the document's own page, so WhatsApp shows its name", () => {
    expect(signerUrl("abc-DEF_1", "fisa_vizionare")).toBe("https://vlad-nedelcu.ro/semneaza/fisa-vizionare/?t=abc-DEF_1");
    expect(signerUrl("x", "rezervare_inchiriere")).toBe("https://vlad-nedelcu.ro/semneaza/rezervare-inchiriere/?t=x");
  });
  it("names only the document type", () => {
    expect(whatsappMessage("fisa_vizionare", "https://x/y")).toBe("Bună ziua! Documentul pentru fișa de vizionare îl puteți semna aici: https://x/y");
    expect(whatsappMessage("rezervare_vanzare", "L")).toBe("Bună ziua! Contractul pentru rezervare vânzare îl puteți semna aici: L");
    expect(whatsappMessage("rezervare_inchiriere", "L")).toBe("Bună ziua! Contractul pentru rezervare închiriere îl puteți semna aici: L");
    expect(whatsappMessage("contract_inchiriere", "L")).toBe("Bună ziua! Contractul pentru închiriere îl puteți semna aici: L");
    expect(whatsappMessage("contract_proprietar", "L")).toBe("Bună ziua! Contractul pentru proprietar îl puteți semna aici: L");
  });
  it("offers the signed copy for download", () => {
    expect(whatsappMessage("oferta_cumparare", "L", true)).toBe("Bună ziua! Documentul semnat pentru oferta fermă de cumpărare îl puteți descărca aici: L");
    expect(whatsappMessage("fisa_vizionare", "L", true)).toBe("Bună ziua! Documentul semnat pentru fișa de vizionare îl puteți descărca aici: L");
    expect(whatsappMessage("rezervare_vanzare", "L", true)).toBe("Bună ziua! Contractul semnat pentru rezervare vânzare îl puteți descărca aici: L");
    expect(whatsappMessage("contract_proprietar", "L", true)).toBe("Bună ziua! Contractul semnat pentru proprietar îl puteți descărca aici: L");
  });
});

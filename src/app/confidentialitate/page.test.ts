import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("privacy page", () => {
  it("says which documents ask for CNP and ID and which for the viewing sheet", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "");
    expect(text).not.toContain("Nu cerem CNP");
    expect(text).toContain("la rezervarea de vânzare și la cea de închiriere: numele, CNP-ul, seria și numărul actului de identitate");
    expect(text).toContain("la fișa de vizionare: numele, CNP-ul, seria și numărul actului de identitate, telefonul");
    expect(text).not.toContain("data nașterii");
    expect(text).toContain("la fișa de vizionare, CNP-ul și actul de identitate sunt obligatorii");
  });

  it("states the legal basis and a real retention period for each kind of data", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "");
    expect(text).not.toContain("[se stabilește");
    expect(text).toContain("Legea nr. 129/2019");
    expect(text).toContain("5 ani de la data tranzacției");
    expect(text).toContain("3 ani de la vizionare");
    expect(text).toContain("6 luni de la trimitere");
    expect(text).toContain("chiria lunară este de cel puțin 10.000 de euro");
  });

  it("covers the owner contract: data, legal basis and retention", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "");
    expect(text).toContain("datele proprietarului din blocul semnatarului sunt aceleași ca la rezervarea de vânzare");
    expect(text).toContain("fișierul contractului încărcat de agenție");
    expect(text).toContain("Îl văd doar părțile contractului și agenția");
    expect(text).toContain("contractul cu proprietarul: încheierea contractului (lit. b)");
    expect(text).toContain("obligația legală din Legea nr. 129/2019 (lit. c), pentru că proprietarul este vânzătorul");
    expect(text).toContain("Contractele cu proprietarii: 5 ani de la încetarea contractului cu agenția");
    expect(text).toContain("art. 21 din Legea nr. 129/2019 ca la rezervări");
  });

  it("covers the representation contract: data, consent, mandatory ID and retention", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("La contractul de reprezentare, proprietarul dă numele, CNP-ul, seria și numărul actului de identitate, cetățenia, domiciliul, telefonul și emailul, ca la rezervarea de vânzare, și răspunde la două întrebări de consimțământ");
    expect(text).toContain("adresa, numerele de carte funciară și cadastral, descrierea, viciile cunoscute");
    expect(text).toContain("datele celei de-a doua persoane cu care sau pentru care acționează proprietarul");
    expect(text).toContain("contractul de reprezentare: încheierea contractului (lit. b); la vânzare, precum și la închiriere când chiria lunară este de cel puțin 10.000 de euro, și obligația legală din Legea nr. 129/2019 (lit. c)");
    expect(text).toContain("dacă ești de acord cu promovarea, unele dintre datele tale pot ajunge pe portaluri imobiliare, în softuri imobiliare și la persoanele interesate de imobil");
    expect(text).toContain("marketing și statistică și promovarea imobilului pe portaluri imobiliare se fac numai cu acordul tău (lit. a), pe care îl poți retrage oricând");
    expect(text).toContain("CNP-ul și actul de identitate sunt obligatorii și la contractul de reprezentare");
    expect(text).toContain("Contractele de reprezentare se păstrează la fel");
  });

  it("covers the purchase offer: data, legal basis and retention", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("Oferta fermă de cumpărare: numele și condițiile pe care le scrii");
    expect(text).toContain("oferta fermă de cumpărare: pașii pe care îi ceri înainte de încheierea contractului de vânzare (lit. b)");
    expect(text).toContain("Ofertele ferme de cumpărare: 5 ani de la data tranzacției");
  });

  it("covers the rental contract: data, legal basis and retention", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("Contractul de închiriere: datele proprietarului și ale chiriașului sunt aceleași ca la rezervarea de închiriere");
    expect(text).toContain("rezervarea și contractul de închiriere: încheierea contractului (lit. b)");
    expect(text).toContain("Rezervările și contractele de închiriere semnate: 5 ani");
    expect(text).toContain("La rezervări, la contractul de închiriere și la fișa de vizionare, CNP-ul și actul de identitate sunt obligatorii");
  });
});

describe("papers sent through a link", () => {
  it("are covered: data, legal basis and retention", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("Documentele trimise prin link: pozele și PDF-urile");
    expect(text).toContain("documentele trimise prin link: verificarea și pregătirea tranzacției pe care ai cerut-o (lit. b)");
    expect(text).toContain("Documentele trimise prin link: 5 ani de la data tranzacției");
  });
});

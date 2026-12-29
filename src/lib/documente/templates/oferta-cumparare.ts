import type { Template } from "../types";

/** The buyer fills in everything, so the terms are signer fields and every clause with a blank is a `signer` block. */
export const ofertaCumparare: Template = {
  kind: "oferta_cumparare",
  version: "oferta_cumparare@1",
  title: "OFERTĂ FERMĂ DE CUMPĂRARE",
  roles: ["client"],
  dealKeys: [],
  signerKeys: ["nume", "adresa", "pret", "moneda", "modalitatePlata", "imprumut", "zileContract", "dataOferta", "bunuri", "mentiuni", "argumentare"],
  blocks: [
    { t: "heading", text: "OFERTĂ FERMĂ DE CUMPĂRARE" },
    {
      t: "signer",
      role: "client",
      text: "Subsemnatul / Subsemnații, {signer.nume}, în calitate de potențial(i) cumpărător(i), intenționez / intenționăm să cumpăr / cumpărăm proprietatea situată la adresa: {signer.adresa}, în următoarele condiții și cu respectarea următoarelor clauze:",
    },
    { t: "heading", text: "1. PREȚUL" },
    { t: "signer", role: "client", text: "Prețul Total de vânzare-cumpărare a Proprietății este de {signer.pret} EUR, în moneda {signer.moneda}." },
    {
      t: "para",
      text: "*Prețul total de vânzare-cumpărare al proprietății nu include cheltuielile de încheiere ale tranzacției de vânzare-cumpărare. Fiecare parte își suportă cheltuielile de încheiere ale tranzacției de vânzare-cumpărare.",
    },
    { t: "heading", text: "2. MODALITATEA DE PLATĂ A PREȚULUI" },
    { t: "signer", role: "client", text: "Prețul de vânzare-cumpărare a Proprietății va fi plătit de către mine după cum urmează:\n{signer.modalitatePlata}" },
    { t: "heading", text: "3. DETALII DESPRE OBȚINEREA ÎMPRUMUTULUI DE CĂTRE CUMPĂRĂTOR PENTRU RESTUL DE PLATĂ (dacă este cazul)" },
    { t: "signer", role: "client", text: "{signer.imprumut}" },
    { t: "heading", text: "4. ÎNCHEIEREA CONTRACTULUI DE VÂNZARE ÎN FORMĂ AUTENTICĂ" },
    {
      t: "signer",
      role: "client",
      text: "Contractul de vânzare-cumpărare a Proprietății în formă autentică se va încheia cel mai târziu în {signer.zileContract} zile (depinde de formalități) de la data de azi, {signer.dataOferta}. În acest termen maxim, va avea loc transmiterea dreptului de proprietate și se va achita integral prețul vânzării.",
    },
    { t: "heading", text: "5. PREDAREA PROPRIETĂȚII" },
    { t: "para", text: "Predarea Proprietății va avea loc la data autentificării contractului de vânzare-cumpărare și încasarea prețului vânzării." },
    { t: "heading", text: "6. BUNURILE MOBILE PERSONALE" },
    {
      t: "signer",
      role: "client",
      text: "Bunurile personale, aflate în/la Proprietate la data prezentării Proprietății către Cumpărător, nu sunt incluse în prețul de vânzare-cumpărare, cu excepția celor menționate:\n{signer.bunuri}",
    },
    { t: "heading", text: "7. COSTURILE LEGATE DE ÎNCHEIEREA TRANZACȚIEI" },
    { t: "para", text: "Vor fi suportate de către părți astfel:" },
    {
      t: "para",
      text: "7.1 CUMPĂRĂTORUL va suporta toate cheltuielile legate de încheierea contractului de vânzare-cumpărare în formă autentică și de împrumutul pentru cumpărare, dacă este cazul, incluzând fără limitare: taxa notarială; comisioanele bancare pentru transferul sumelor în contul Vânzătorului; costurile de înscriere a Proprietății pe numele Cumpărătorului în cartea funciară, toate cheltuielile legate de solicitarea, aprobarea și obținerea împrumutului pentru cumpărarea Proprietății, dacă este cazul.",
    },
    {
      t: "para",
      text: "7.2 VÂNZĂTORUL va suporta impozitul pe vânzarea proprietății și toate cheltuielile legate de pregătirea actelor Proprietății pentru vânzare, dacă este cazul, incluzând fără limitare: realizarea documentațiilor cadastrale și înscrierea documentelor de proprietate în cartea funciară, realizarea de copii legalizate ale actelor de proprietate, obținerea extrasului de carte funciară și a certificatului fiscal pentru autentificare și a extrasului de nomenclator stradal, costul deschiderii contului bancar pentru încasarea prețului de vânzare-cumpărare a Proprietății precum și comisionul de retragere a numerarului din contul deschis.",
    },
    { t: "heading", text: "8. MENȚIUNI (dacă este cazul)" },
    { t: "signer", role: "client", text: "{signer.mentiuni}" },
    { t: "heading", text: "9. ARGUMENTARE (dacă este cazul)" },
    { t: "signer", role: "client", text: "{signer.argumentare}" },
  ],
};

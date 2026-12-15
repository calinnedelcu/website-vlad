import type { Template } from "../../types";

/** Read-only: the text documents signed on @1 were signed on. New documents use the current template. */

export const fisaVizionareV1: Template = {
  kind: "fisa_vizionare",
  version: "fisa_vizionare@1",
  title: "FISA DE VIZIONARE",
  roles: ["client"],
  dealKeys: ["adresa"],
  signerKeys: ["nume", "dataNasterii", "telefon", "email", "sursa"],
  blocks: [
    { t: "heading", text: "FISA DE VIZIONARE" },
    { t: "para", text: "Adresa Proprietate: {deal.adresa}" },
    {
      t: "signer",
      role: "client",
      text: [
        "Nume complet: {signer.nume}",
        "Data nașterii: {signer.dataNasterii}",
        "Telefon: {signer.telefon}",
        "Mail: {signer.email}",
        "Sursa (de unde ați auzit prima oară de proprietate): {signer.sursa}",
      ].join("\n"),
    },
    { t: "heading", text: "Consimțământ pentru Prelucrarea Datelor cu Caracter Personal" },
    {
      t: "para",
      text: "Prin semnarea prezentului contract, declar că am luat la cunoștință și sunt de acord cu prelucrarea datelor mele cu caracter personal de către un colaborator SC TRIMBITASU COMEDY ESTATE SRL în conformitate cu Regulamentul General privind Protecția Datelor (GDPR) nr. 679/2016 și legislația națională aplicabilă.",
    },
    {
      t: "para",
      text: "1. Tipurile de Date Colectate: Datele cu caracter personal care vor fi colectate și prelucrate pot include, dar nu se limitează la: nume, prenume, data nașterii, adresa electronica (email), numar de telefon, sursa prin care a fost contactat colaboratorul.",
    },
    {
      t: "para",
      text: "2. Scopul Prelucrării: Datele mele cu caracter personal vor fi prelucrate în scopul indeplinirii obligatiilor contractuale fata de proprietarul proprietatii in care s-a facut vizionarea, dar si scopuri de marketing sau propuneri pentru viitoare proprietati.",
    },
    {
      t: "para",
      text: "3. Destinatarii Datelor: Datele cu caracter personal pot fi transmise către următoarele categorii de destinatari: parteneri de afaceri, furnizori de servicii, autorități publice, etc. .",
    },
    { t: "para", text: "4. Drepturile Persoanei Vizate: În conformitate cu GDPR, am fost informat(ă) că am următoarele drepturi:" },
    { t: "para", text: "- Dreptul de acces la datele mele personale;" },
    { t: "para", text: "- Dreptul de rectificare a datelor inexacte sau incomplete;" },
    { t: "para", text: "- Dreptul de ștergere a datelor (\"dreptul de a fi uitat\");" },
    { t: "para", text: "- Dreptul de restricționare a prelucrării;" },
    { t: "para", text: "- Dreptul la portabilitatea datelor;" },
    { t: "para", text: "- Dreptul de a mă opune prelucrării datelor pentru scopuri de marketing direct;" },
    {
      t: "para",
      text: "- Dreptul de a-mi retrage consimțământul în orice moment, fără a afecta legalitatea prelucrării efectuate pe baza consimțământului înainte de retragerea acestuia.",
    },
    { t: "para", text: "5. Durata Stocării Datelor: Datele mele cu caracter personal vor fi stocate pentru o perioadă nelimitată." },
    {
      t: "para",
      text: "6. Contact pentru Probleme de Confidențialitate: În cazul în care am întrebări sau doresc să exercit unul dintre drepturile menționate mai sus, pot contacta administratorul firmei SC TRIMBITASU COMEDY ESTATE SRL la numarul de telefon 0730.928.310 sau la adresa de mail trimbitasu@gmail.com.",
    },
    {
      t: "para",
      text: "Declar că am citit, înțeles și sunt de acord cu termenii de mai sus referitori la prelucrarea datelor mele cu caracter personal.",
    },
  ],
};

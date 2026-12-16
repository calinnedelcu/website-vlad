import type { DocKind } from "../../lib/documente";
import { SIGN_PAGES } from "../../lib/semnare-pagini";
import { site } from "../../lib/site";

/** `https://wa.me/<digits>?text=…`; without a usable phone, `wa.me/?text=…` lets Vlad pick the contact. */
export function whatsappLink(phone: string | undefined, text: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `40${digits.slice(1)}`; // national Romanian number
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const signerUrl = (token: string, kind: DocKind): string => `${site.url}/semneaza/${SIGN_PAGES[kind].slug}/?t=${token}`;

/** The document's name in the WhatsApp message, with the pronoun and "signed" that agree with it. */
const MESSAGE_NAME: Record<DocKind, { name: string; it: string; signed: string }> = {
  fisa_vizionare: { name: "Fișa de vizionare", it: "o", signed: "semnată" },
  rezervare_vanzare: { name: "Rezervare vânzare", it: "o", signed: "semnată" },
  rezervare_inchiriere: { name: "Rezervare închiriere", it: "o", signed: "semnată" },
  contract_proprietar: { name: "Contract proprietar", it: "îl", signed: "semnat" },
};

export const whatsappMessage = (kind: DocKind, link: string, download = false): string => {
  const { name, it, signed } = MESSAGE_NAME[kind];
  return download
    ? `Bună ziua! ${name} ${signed} ${it} puteți descărca aici: ${link}`
    : `Bună ziua! ${name} ${it} puteți completa și semna aici: ${link}`;
};

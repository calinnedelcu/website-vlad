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

export const uploadUrl = (token: string): string => `${site.url}/trimite-acte/?t=${token}`;
export const uploadMessage = (link: string): string => `Bună ziua! Documentele pentru proprietate le puteți trimite aici, direct din telefon: ${link}`;

/** How the WhatsApp message names each document: "<noun> pentru <what>". */
const MESSAGE_NAME: Record<DocKind, { noun: string; what: string }> = {
  fisa_vizionare: { noun: "Documentul", what: "fișa de vizionare" },
  rezervare_vanzare: { noun: "Contractul", what: "rezervare vânzare" },
  rezervare_inchiriere: { noun: "Contractul", what: "rezervare închiriere" },
  contract_inchiriere: { noun: "Contractul", what: "închiriere" },
  contract_proprietar: { noun: "Contractul", what: "proprietar" },
  contract_reprezentare: { noun: "Contractul", what: "reprezentare exclusivă" },
  oferta_cumparare: { noun: "Documentul", what: "oferta fermă de cumpărare" },
};

export const whatsappMessage = (kind: DocKind, link: string, download = false): string => {
  const { noun, what } = MESSAGE_NAME[kind];
  return download
    ? `Bună ziua! ${noun} semnat pentru ${what} îl puteți descărca aici: ${link}`
    : `Bună ziua! ${noun} pentru ${what} îl puteți semna aici: ${link}`;
};

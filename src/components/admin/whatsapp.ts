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

export const whatsappMessage = (propertyTitle: string, link: string, download = false): string =>
  download
    ? `Bună ziua! Documentul semnat pentru ${propertyTitle} îl puteți descărca aici: ${link}`
    : `Bună ziua! Documentul pentru ${propertyTitle} îl puteți completa și semna aici: ${link}`;

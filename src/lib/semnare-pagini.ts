import type { DocKind } from "./documente";

/**
 * One signing page per document kind, so the WhatsApp card names the document.
 * The card images are built by scripts/build-og.mjs from the same slugs and titles.
 */
export const SIGN_PAGES: Record<DocKind, { slug: string; title: string }> = {
  fisa_vizionare: { slug: "fisa-vizionare", title: "Fișa de vizionare" },
  rezervare_vanzare: { slug: "rezervare-vanzare", title: "Rezervare de vânzare" },
  rezervare_inchiriere: { slug: "rezervare-inchiriere", title: "Rezervare de închiriere" },
  contract_inchiriere: { slug: "contract-inchiriere", title: "Contract de închiriere" },
  contract_proprietar: { slug: "contract-proprietar", title: "Contract cu proprietarul" },
  contract_reprezentare: { slug: "contract-reprezentare", title: "Contract de reprezentare" },
  oferta_cumparare: { slug: "oferta-cumparare", title: "Ofertă fermă de cumpărare" },
};

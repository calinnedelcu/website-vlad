import { ApiError, type SignedDocument, type SignInfo } from "../../lib/api";
import { getTemplate, type DocData, type SignerFields } from "../../lib/documente";
import type { Evidence } from "../../lib/pdf/layout";

/** A link that cannot be used any more; each has its own page. */
export type Terminal = "invalid" | "expired" | "cancelled" | "signed";

export interface Described {
  message: string;
  terminal?: Terminal;
}

const GENERIC = "A apărut o eroare. Încearcă din nou.";

export function describeError(e: unknown): Described {
  if (!(e instanceof ApiError)) return { message: GENERIC };
  switch (e.code) {
    case "link_invalid":
      return { message: "Linkul nu e valid. Cere-i lui Vlad unul nou.", terminal: "invalid" };
    case "link_expirat":
      return { message: "Linkul a expirat. Cere-i lui Vlad unul nou.", terminal: "expired" };
    case "document_anulat":
      return { message: "Documentul a fost anulat. Dacă nu te așteptai la asta, scrie-i lui Vlad.", terminal: "cancelled" };
    case "deja_semnat":
      return { message: "Ai semnat deja acest document.", terminal: "signed" };
    case "text_diferit":
      return { message: "Textul documentului s-a schimbat. Reîncarcă pagina și verifică din nou." };
    case "semnatura_goala":
      return { message: "Semnătura e prea scurtă. Semnează în câmpul de mai sus." };
    case "semnatura_prea_mare":
      return { message: "Imaginea semnăturii e prea mare. Șterge și semnează din nou, mai mic." };
    case "incomplet":
      return { message: "Documentul nu e încă semnat de ambele părți." };
    case "retea":
    case "indisponibil":
      return { message: e.mesaj };
    default:
      return { message: GENERIC };
  }
}

/** Which screen `GET /sign/:token` leads to. */
export function stateOfInfo(i: Pick<SignInfo, "signed" | "complete">): "form" | "waiting" | "complete" {
  if (!i.signed) return "form";
  return i.complete ? "complete" : "waiting";
}

export const toDocData = (d: SignedDocument): DocData => ({
  template: getTemplate(d.kind),
  deal: d.deal,
  signers: Object.fromEntries(d.signers.map((s) => [s.role, s.fields as unknown as SignerFields])),
});

export const toEvidence = (d: SignedDocument): Evidence => ({
  documentId: d.documentId,
  documentSha256: d.documentSha256,
  signers: d.signers.map((s) => ({
    role: s.role,
    nume: s.fields.nume ?? "",
    signedAt: s.signedAt,
    telefon: s.telefon,
    ip: s.ip ?? "necunoscut",
  })),
});

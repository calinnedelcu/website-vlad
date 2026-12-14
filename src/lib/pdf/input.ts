import { getTemplate, type DocData, type DocKind, type SignerFields, type SignerRole } from "../documente";
import type { Evidence } from "./layout";

/** What both the signing page (`SignedDocument`) and the admin (`DocDetail`) know about a finished document. */
export interface PdfSource {
  documentId: string;
  kind: DocKind;
  templateVersion: string;
  deal: Record<string, string>;
  documentSha256: string | null;
  signers: { role: SignerRole; fields: Record<string, string>; signedAt: string | null; ip: string | null }[];
}

export const VERSION_MESSAGE =
  "Documentul a fost creat cu o versiune veche a modelului și nu poate fi afișat corect. Creează un document nou.";

/** The document was made with another template version than this site has: rendering it would show text nobody signed. */
export class TemplateVersionError extends Error {
  constructor() {
    super(VERSION_MESSAGE);
    this.name = "TemplateVersionError";
  }
}

/** Template data and evidence section for `renderPdf`; a missing IP reads "necunoscut". */
export function toPdfInput(d: PdfSource): { data: DocData; evidence: Evidence } {
  if (d.templateVersion !== getTemplate(d.kind).version) throw new TemplateVersionError();
  return {
    data: {
      template: getTemplate(d.kind),
      deal: d.deal,
      signers: Object.fromEntries(d.signers.map((s) => [s.role, s.fields as unknown as SignerFields])),
    },
    evidence: {
      documentId: d.documentId,
      documentSha256: d.documentSha256 ?? "",
      signers: d.signers.map((s) => ({
        role: s.role,
        nume: s.fields.nume ?? "",
        signedAt: s.signedAt ?? "",
        telefon: s.fields.telefon ?? "",
        ip: s.ip ?? "necunoscut",
      })),
    },
  };
}

/** Starts a browser download of `bytes` under `name`. */
export function saveBytes(name: string, bytes: Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

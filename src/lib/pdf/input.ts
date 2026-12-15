import { templateByVersion, type DocData, type DocKind, type SignerFields, type SignerRole } from "../documente";
import type { DocStatus } from "../documente/api-types";
import type { Evidence } from "./layout";

/** What both the signing page (`SignedDocument`) and the admin (`DocDetail`) know about a document, at any stage. */
export interface PdfSource {
  documentId: string;
  kind: DocKind;
  templateVersion: string;
  status: DocStatus;
  /** The signer downloading it; other parties who signed are then withheld until the document is complete. */
  role?: SignerRole;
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

export const FILE_MISMATCH_MESSAGE = "Fișierul contractului nu corespunde. Scrie-i lui Vlad.";

/** The uploaded contract differs from the one whose hash was signed: its pages must not go into the final PDF. */
export class FileMismatchError extends Error {
  constructor() {
    super(FILE_MISMATCH_MESSAGE);
    this.name = "FileMismatchError";
  }
}

/** Throws `FileMismatchError` unless the lowercase hex SHA-256 of `bytes` is `sha256`. */
export async function verifyOriginal(bytes: Uint8Array, sha256: string): Promise<void> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  if (hex !== sha256) throw new FileMismatchError();
}

/**
 * Template data, evidence section and withheld parties for `renderPdf`. Only signers who signed fill their block;
 * an unsigned one has an empty `signedAt`. A missing IP reads "necunoscut".
 */
export function toPdfInput(d: PdfSource): { data: DocData; evidence: Evidence; withheld: SignerRole[] } {
  const template = templateByVersion(d.templateVersion);
  if (!template || template.kind !== d.kind) throw new TemplateVersionError();
  const inProgress = d.status !== "semnat";
  const signed = d.signers.filter((s) => s.signedAt);
  return {
    data: {
      template,
      deal: d.deal,
      signers: Object.fromEntries(signed.map((s) => [s.role, s.fields as unknown as SignerFields])),
    },
    evidence: {
      documentId: d.documentId,
      documentSha256: d.documentSha256 ?? "",
      inProgress,
      signers: d.signers.map((s) => ({
        role: s.role,
        nume: s.fields.nume ?? "",
        signedAt: s.signedAt ?? "",
        telefon: s.fields.telefon ?? "",
        ip: s.ip ?? "necunoscut",
      })),
    },
    withheld: inProgress && d.role ? signed.filter((s) => s.role !== d.role).map((s) => s.role) : [],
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

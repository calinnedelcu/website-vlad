import { ApiError, getSignatureFile } from "../../lib/api";
import type { SignerRole } from "../../lib/documente";
import type { DocDetail } from "../../lib/documente/api-types";
import { FileMismatchError, TemplateVersionError, toPdfInput, verifyOriginal } from "../../lib/pdf/input";

export type Signatures = Partial<Record<SignerRole, Uint8Array>>;

export async function loadSignatures(d: DocDetail): Promise<Signatures> {
  const out: Signatures = {};
  for (const s of d.signers) if (s.signatureKey) out[s.role] = await getSignatureFile(s.signatureKey);
  return out;
}

/** The uploaded owner contract, checked against the hash it was signed with; undefined for other kinds or before upload. */
export async function loadOriginal(d: DocDetail): Promise<Uint8Array | undefined> {
  if (d.kind !== "contract_proprietar" || !d.fileUploaded) return undefined;
  const bytes = await getSignatureFile(`contracts/${d.documentId}/original.pdf`);
  await verifyOriginal(bytes, d.dealFields.fileSha256);
  return bytes;
}

/** The pdf renderer (pdf-lib, fonts) is loaded only when a PDF is actually needed. */
export async function makePdf(d: DocDetail, signatures: Signatures, original?: Uint8Array): Promise<Uint8Array> {
  const { renderPdf } = await import("../../lib/pdf/render");
  const { data, evidence } = toPdfInput({ ...d, deal: d.dealFields });
  return renderPdf(data, evidence, signatures, [], original);
}

/** Romanian text for a failed PDF; anything else (pdf-lib's English errors on a broken or encrypted file) gets the generic one. */
export function pdfErrorMessage(e: unknown): string {
  if (e instanceof ApiError || e instanceof TemplateVersionError || e instanceof FileMismatchError) return e.message;
  return "Nu am putut crea PDF-ul. Încearcă din nou.";
}

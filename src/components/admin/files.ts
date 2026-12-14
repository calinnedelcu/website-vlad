import { getSignatureFile } from "../../lib/api";
import type { SignerRole } from "../../lib/documente";
import type { DocDetail } from "../../lib/documente/api-types";
import { detailToPdfInput } from "./export";

export type Signatures = Partial<Record<SignerRole, Uint8Array>>;

export async function loadSignatures(d: DocDetail): Promise<Signatures> {
  const out: Signatures = {};
  for (const s of d.signers) if (s.signatureKey) out[s.role] = await getSignatureFile(s.signatureKey);
  return out;
}

/** The pdf renderer (pdf-lib, fonts) is loaded only when a PDF is actually needed. */
export async function makePdf(d: DocDetail, signatures: Signatures): Promise<Uint8Array> {
  const { renderPdf } = await import("../../lib/pdf/render");
  const { data, evidence } = detailToPdfInput(d);
  return renderPdf(data, evidence, signatures);
}

export function saveBytes(name: string, bytes: Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

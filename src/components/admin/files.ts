import { getSignatureFile } from "../../lib/api";
import type { SignerRole } from "../../lib/documente";
import type { DocDetail } from "../../lib/documente/api-types";
import { toPdfInput } from "../../lib/pdf/input";

export type Signatures = Partial<Record<SignerRole, Uint8Array>>;

export async function loadSignatures(d: DocDetail): Promise<Signatures> {
  const out: Signatures = {};
  for (const s of d.signers) if (s.signatureKey) out[s.role] = await getSignatureFile(s.signatureKey);
  return out;
}

/** The pdf renderer (pdf-lib, fonts) is loaded only when a PDF is actually needed. */
export async function makePdf(d: DocDetail, signatures: Signatures): Promise<Uint8Array> {
  const { renderPdf } = await import("../../lib/pdf/render");
  const { data, evidence } = toPdfInput({ ...d, deal: d.dealFields });
  return renderPdf(data, evidence, signatures);
}

import { getTemplate, type DocData, type SignerFields, type SignerRole } from "../../lib/documente";
import type { DocDetail, RequestRow } from "../../lib/documente/api-types";
import type { Evidence } from "../../lib/pdf/layout";

const TZ = "Europe/Bucharest";

/** `export-YYYY-MM-DD.zip`, the date as it is in Bucharest. */
export function exportZipName(now: Date): string {
  return `export-${new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now)}.zip`;
}

/** ASCII file name stem: kind, property, first 8 chars of the id. */
export function fileBase(d: Pick<DocDetail, "kind" | "propertyTitle" | "documentId">): string {
  const slug = d.propertyTitle
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `${d.kind}-${slug || "document"}-${d.documentId.slice(0, 8)}`;
}

/** What `renderPdf` needs, from the admin's document detail. */
export function detailToPdfInput(d: DocDetail): { data: DocData; evidence: Evidence } {
  const data: DocData = {
    template: getTemplate(d.kind),
    deal: d.dealFields,
    signers: Object.fromEntries(d.signers.map((s) => [s.role, s.fields as unknown as SignerFields])),
  };
  const evidence: Evidence = {
    documentId: d.documentId,
    documentSha256: d.documentSha256 ?? "",
    signers: d.signers.map((s) => ({
      role: s.role,
      nume: s.fields.nume ?? "",
      signedAt: s.signedAt ?? "",
      telefon: s.fields.telefon ?? "",
      ip: s.ip ?? "necunoscut",
    })),
  };
  return { data, evidence };
}

export interface ExportItem {
  detail: DocDetail;
  /** Rendered PDF; null when the document is not fully signed. */
  pdf: Uint8Array | null;
  signatures: Partial<Record<SignerRole, Uint8Array>>;
}

/** The archive layout: `data.json`, `pdf/<base>.pdf`, `semnaturi/<base>-<role>.png`. */
export function buildExportFiles(items: ExportItem[], requests: RequestRow[], now: Date): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  const json = { exportedAt: now.toISOString(), requests, documents: items.map((i) => i.detail) };
  out["data.json"] = new TextEncoder().encode(JSON.stringify(json, null, 2));
  for (const { detail, pdf, signatures } of items) {
    const base = fileBase(detail);
    if (pdf) out[`pdf/${base}.pdf`] = pdf;
    for (const [role, bytes] of Object.entries(signatures) as [SignerRole, Uint8Array][]) {
      out[`semnaturi/${base}-${role}.png`] = bytes;
    }
  }
  return out;
}

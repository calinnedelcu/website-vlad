import type { SignerRole } from "../../lib/documente";
import type { DocDetail, RequestRow } from "../../lib/documente/api-types";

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

export interface ExportItem {
  detail: DocDetail;
  /** Rendered PDF; null when the document is not fully signed. */
  pdf: Uint8Array | null;
  signatures: Partial<Record<SignerRole, Uint8Array>>;
  /** The uploaded owner contract, for a `contract_proprietar` whose file is in R2. */
  original?: Uint8Array;
}

/** A document that could not be fetched or rendered; it is listed in data.json instead of aborting the export. */
export interface SkippedDoc {
  id: string;
  error: string;
}

/** The archive layout: `data.json`, `pdf/<base>.pdf`, `pdf/<base>-original.pdf` (uploaded contracts), `semnaturi/<base>-<role>.png`. */
export function buildExportFiles(
  items: ExportItem[],
  requests: RequestRow[],
  now: Date,
  skipped: SkippedDoc[] = [],
): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  const json = { exportedAt: now.toISOString(), requests, documents: items.map((i) => i.detail), skipped };
  out["data.json"] = new TextEncoder().encode(JSON.stringify(json, null, 2));
  for (const { detail, pdf, signatures, original } of items) {
    const base = fileBase(detail);
    if (pdf) out[`pdf/${base}.pdf`] = pdf;
    if (original) out[`pdf/${base}-original.pdf`] = original;
    for (const [role, bytes] of Object.entries(signatures) as [SignerRole, Uint8Array][]) {
      out[`semnaturi/${base}-${role}.png`] = bytes;
    }
  }
  return out;
}

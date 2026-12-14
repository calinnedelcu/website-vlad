"use client";

import { useState } from "react";
import { getDocument, listDocuments, listRequests } from "../../lib/api";
import { useAdmin } from "./AdminShell";
import { buildExportFiles, exportZipName, type ExportItem } from "./export";
import { saveBytes } from "../../lib/pdf/input";
import { loadSignatures, makePdf } from "./files";
import { BUTTON_LINE } from "./ui";

/** Fetches everything, renders the PDFs and downloads one ZIP (`data.json`, `pdf/`, `semnaturi/`). Built in the browser. */
export function ExportButton() {
  const { fail } = useAdmin();
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setError(null);
    try {
      setProgress("Se citește lista…");
      const [requests, docs] = await Promise.all([listRequests(), listDocuments()]);
      const items: ExportItem[] = [];
      for (const [i, summary] of docs.entries()) {
        setProgress(`Se pregătește documentul ${i + 1} din ${docs.length}…`);
        const detail = await getDocument(summary.id);
        const signatures = await loadSignatures(detail);
        const pdf = detail.status === "semnat" ? await makePdf(detail, signatures) : null;
        items.push({ detail, pdf, signatures });
      }
      setProgress("Se arhivează…");
      const { zipSync } = await import("fflate");
      const files = buildExportFiles(items, requests, new Date());
      // PDFs and PNGs are already compressed: store them, deflate only the JSON.
      const entries = Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [name, [bytes, { level: name.endsWith(".json") ? 6 : 0 }] as [Uint8Array, { level: 0 | 6 }]]),
      );
      saveBytes(exportZipName(new Date()), zipSync(entries), "application/zip");
    } catch (e) {
      setError(fail(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <div>
      <button type="button" className={BUTTON_LINE} onClick={run} disabled={progress !== null}>
        {progress ?? "Export"}
      </button>
      {error && (
        <p className="text-bronze mt-2 text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

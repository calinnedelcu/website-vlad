"use client";

import { useState } from "react";
import { ApiError, getDocument, listDocuments, listRequests } from "../../lib/api";
import { useAdmin } from "./AdminShell";
import { buildExportFiles, exportZipName, type ExportItem, type SkippedDoc } from "./export";
import { saveBytes } from "../../lib/pdf/input";
import { loadOriginal, loadSignatures, makePdf, pdfErrorMessage } from "./files";

const NOTE = "text-bronze md:border-line md:bg-paper pb-3 text-sm md:absolute md:top-full md:right-0 md:z-20 md:mt-2 md:w-72 md:border md:p-3";

/** `onMessage`: a notice or an error appeared, make this button visible. Fetches everything, renders the PDFs and downloads one ZIP (`data.json`, `pdf/` with the uploaded contracts, `semnaturi/`). Built in the browser. */
export function ExportButton({ className, onMessage }: { className: string; onMessage: () => void }) {
  const { fail } = useAdmin();
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async () => {
    setError(null);
    setNotice(null);
    try {
      setProgress("Se citește lista…");
      const [requests, docs] = await Promise.all([listRequests(), listDocuments()]);
      const items: ExportItem[] = [];
      const skipped: SkippedDoc[] = [];
      for (const [i, summary] of docs.entries()) {
        setProgress(`Se pregătește documentul ${i + 1} din ${docs.length}…`);
        try {
          const detail = await getDocument(summary.id);
          const signatures = await loadSignatures(detail);
          const original = await loadOriginal(detail);
          const pdf = detail.status === "semnat" ? await makePdf(detail, signatures, original) : null;
          items.push({ detail, pdf, signatures, original });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) throw e; // session over: stop, do not skip everything
          skipped.push({ id: summary.id, error: pdfErrorMessage(e) });
        }
      }
      setProgress("Se arhivează…");
      const { zipSync } = await import("fflate");
      const files = buildExportFiles(items, requests, new Date(), skipped);
      // PDFs and PNGs are already compressed: store them, deflate only the JSON.
      const entries = Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [name, [bytes, { level: name.endsWith(".json") ? 6 : 0 }] as [Uint8Array, { level: 0 | 6 }]]),
      );
      saveBytes(exportZipName(new Date()), zipSync(entries), "application/zip");
      if (skipped.length) {
        setNotice(`${skipped.length} ${skipped.length === 1 ? "document nu a putut fi exportat" : "documente nu au putut fi exportate"}. Lista și motivul sunt în data.json, la „skipped”.`);
        onMessage();
      }
    } catch (e) {
      setError(fail(e));
      onMessage();
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="relative">
      <button type="button" className={className} onClick={run} disabled={progress !== null}>
        {progress ?? "Export"}
      </button>
      {notice && (
        <p className={NOTE} role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className={NOTE} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

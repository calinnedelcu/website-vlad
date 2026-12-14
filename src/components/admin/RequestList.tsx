"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, deleteDocument, deleteRequest, patchRequest } from "../../lib/api";
import type { RequestRow } from "../../lib/documente/api-types";
import { Confirm } from "./Confirm";
import { REQUEST_KIND_LABEL, REQUEST_STATUS_LABEL } from "./state";
import { BUTTON_DANGER, BUTTON_LINE, fmtDateTime } from "./ui";

const ignoreMissing = (e: unknown) => {
  if (!(e instanceof ApiError && e.status === 404)) throw e;
};

export function RequestList({ rows, onChange, fail }: { rows: RequestRow[]; onChange: () => void; fail: (e: unknown) => string }) {
  const [deleting, setDeleting] = useState<RequestRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reject = async (r: RequestRow) => {
    setError(null);
    try {
      await patchRequest(r.id, "respins");
      onChange();
    } catch (e) {
      setError(fail(e));
    }
  };

  if (!rows.length) return <p className="text-muted py-8 text-sm">Nu există cereri.</p>;
  return (
    <>
      {error && (
        <p className="text-bronze py-3 text-sm" role="alert">
          {error}
        </p>
      )}
      <ul className="divide-line divide-y">
        {rows.map((r) => (
          <li key={r.id} className="py-4">
            <div className="grid gap-1 md:grid-cols-[1.2fr_1.6fr_1.4fr_auto] md:gap-6">
              <span className="text-muted text-sm">{fmtDateTime(r.createdAt)}</span>
              <span className="text-ink">{r.propertyTitle}</span>
              <span className="text-ink-soft text-sm">
                {r.name}
                <br />
                <a className="underline-offset-4 hover:underline" href={`tel:${r.phone.replace(/\s/g, "")}`}>
                  {r.phone}
                </a>{" "}
                · {r.email}
              </span>
              <span className="text-sm">
                {REQUEST_KIND_LABEL[r.kind]} · <span className={r.status === "nou" ? "text-bronze" : "text-muted"}>{REQUEST_STATUS_LABEL[r.status]}</span>
              </span>
            </div>
            {r.message && <p className="text-ink-soft mt-2 text-sm whitespace-pre-line">„{r.message}”</p>}
            <div className="mt-3 flex flex-wrap gap-3">
              {r.documentId ? (
                <Link className={BUTTON_LINE} href={`/admin/document/?id=${encodeURIComponent(r.documentId)}`}>
                  Vezi documentul
                </Link>
              ) : (
                <Link className={BUTTON_LINE} href={`/admin/nou/?cerere=${encodeURIComponent(r.id)}`}>
                  Creează document
                </Link>
              )}
              {r.status === "nou" && (
                <button type="button" className={BUTTON_LINE} onClick={() => reject(r)}>
                  Respinge
                </button>
              )}
              <button type="button" className={BUTTON_DANGER} onClick={() => setDeleting(r)}>
                Șterge
              </button>
            </div>
          </li>
        ))}
      </ul>
      {deleting && (
        <Confirm
          title="Ștergi cererea?"
          confirmLabel="Șterge cererea"
          danger
          option={deleting.documentId ? "Șterge și documentul creat din această cerere (datele semnatarilor și semnăturile)" : undefined}
          onCancel={() => setDeleting(null)}
          onConfirm={async (alsoDoc) => {
            try {
              if (alsoDoc && deleting.documentId) await deleteDocument(deleting.documentId).catch(ignoreMissing);
              await deleteRequest(deleting.id).catch(ignoreMissing);
            } catch (e) {
              return fail(e);
            }
            setDeleting(null);
            onChange();
          }}
        >
          <p>
            Se șterg definitiv cererea de la <strong>{deleting.name}</strong> ({deleting.propertyTitle}), cu telefonul și emailul. Nu se poate anula.
          </p>
          {deleting.documentId && (
            <p>Cererea are un document. Dacă îl lași, datele clientului rămân în el; bifează mai jos pentru ștergere completă.</p>
          )}
        </Confirm>
      )}
    </>
  );
}

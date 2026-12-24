"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteDocument, deleteRequest, patchRequest } from "../../lib/api";
import type { RequestRow } from "../../lib/documente/api-types";
import { Confirm } from "./Confirm";
import { Menu } from "./Menu";
import { PropertyPhoto } from "./PropertyPhoto";
import { ignoreMissing, REQUEST_STATUS_LABEL } from "./state";
import { ACTION, fmtWhen, MENU_ITEM } from "./ui";

/** The rows of a list of requests, to be placed in a `<ul>`. */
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

  return (
    <>
      {error && (
        <li className="text-bronze py-3 text-sm" role="alert">
          {error}
        </li>
      )}
      {rows.map((r) => {
        const tel = `tel:${r.phone.replace(/\s/g, "")}`;
        return (
          <li key={r.id} className="flex gap-4 py-4">
            <PropertyPhoto slug={r.propertySlug} className="size-19" />
            <div className="min-w-0 flex-1">
              <p className="text-ink leading-snug">
                {r.name} {r.kind === "vizionare" ? "vrea o vizionare" : "vrea să rezerve"}
              </p>
              <p className="text-muted text-sm">
                {r.propertyTitle} · {fmtWhen(r.createdAt)}
                {r.status !== "nou" && ` · ${REQUEST_STATUS_LABEL[r.status]}`}
              </p>
              <p className="text-muted text-sm break-words">
                <a className="underline-offset-4 hover:underline" href={tel}>
                  {r.phone}
                </a>{" "}
                ·{" "}
                <a className="underline-offset-4 hover:underline" href={`mailto:${r.email}`}>
                  {r.email}
                </a>
              </p>
              {r.message && <p className="text-ink-soft mt-1 text-sm whitespace-pre-line">„{r.message}”</p>}
              <div className="flex items-center gap-5">
                <a className={`${ACTION} md:hidden`} href={tel}>
                  Sună
                </a>
                {r.documentId ? (
                  <Link className={ACTION} href={`/admin/document/?id=${encodeURIComponent(r.documentId)}`}>
                    Vezi documentul
                  </Link>
                ) : (
                  <Link className={ACTION} href={`/admin/nou/?cerere=${encodeURIComponent(r.id)}`}>
                    {r.kind === "vizionare" ? "Creează fișa" : "Creează rezervarea"}
                  </Link>
                )}
                <Menu className="ml-auto" label={<>⋯<span className="sr-only"> Mai multe pentru cererea de la {r.name}</span></>}>
                  {r.status === "nou" && (
                    <button type="button" className={MENU_ITEM} onClick={() => reject(r)}>
                      Respinge cererea
                    </button>
                  )}
                  <button type="button" className={MENU_ITEM} onClick={() => setDeleting(r)}>
                    Șterge cererea
                  </button>
                </Menu>
              </div>
            </div>
          </li>
        );
      })}
      {deleting && (
        <li className="contents">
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
        </li>
      )}
    </>
  );
}

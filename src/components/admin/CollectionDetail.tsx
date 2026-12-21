"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { deleteCollectedFile, deleteCollection, getCollectedFile, getCollection, regenerateCollection, type CollectionLink } from "../../lib/api";
import { downloadName, type CollectedFile } from "../../lib/colectare";
import { saveBytes } from "../../lib/pdf/input";
import { formatSize } from "../../lib/size";
import { useAdmin } from "./AdminShell";
import { CollectionLinkCard } from "./CollectionLinkCard";
import { Confirm } from "./Confirm";
import { ignoreMissing } from "./state";
import { BUTTON_DANGER, BUTTON_LINE, fmtDateTime } from "./ui";
import { useLoad } from "./useLoad";

type Dialog = { t: "delete" } | { t: "regen" } | { t: "file"; file: CollectedFile };
const SMALL = "text-sm underline underline-offset-4 disabled:opacity-40";

export function CollectionDetail({ id }: { id: string }) {
  const router = useRouter();
  const { fail } = useAdmin();
  const { data: c, error, reload } = useLoad(useCallback(() => getCollection(id), [id]));
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [link, setLink] = useState<CollectionLink | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!c) return error ? <p className="text-bronze" role="alert">{error}</p> : <p role="status">Se încarcă…</p>;

  const download = async (file: CollectedFile) => {
    setBusyFile(file.id);
    setActionError(null);
    try {
      saveBytes(downloadName(c.items, c.files, file), await getCollectedFile(c.id, file.id), file.type);
    } catch (e) {
      setActionError(fail(e));
    } finally {
      setBusyFile(null);
    }
  };
  /** Runs a dialog's action; a returned message keeps the dialog open. */
  const run = (action: () => Promise<void>) => async () => {
    try {
      await action();
    } catch (e) {
      return fail(e);
    }
    setDialog(null);
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow text-muted">Documente primite</p>
        <h1 className="display-md text-ink mt-2">{c.propertyTitle}</h1>
        <p className="text-ink-soft mt-2 text-sm">
          {[c.personName, c.phone, `Creată ${fmtDateTime(c.createdAt)}`, `linkul e valabil până la ${fmtDateTime(c.expiresAt)}`].filter(Boolean).join(" · ")}
        </p>
      </div>
      {link && <CollectionLinkCard link={link} phone={c.phone ?? undefined} />}
      {/* A failed reload must not hide the new link: it is shown only once. */}
      {(actionError ?? error) && <p className="text-bronze text-sm" role="alert">{actionError ?? error}</p>}
      <ul className="divide-line border-line divide-y border-y">
        {c.items.map((item, i) => {
          const files = c.files.filter((f) => f.item === i);
          return (
            <li key={item} className="grid gap-2 py-4 md:grid-cols-[1.5fr_2fr] md:gap-6">
              <span className="text-ink flex flex-wrap items-center gap-3 self-start">
                {item}
                <span className={`border px-2 py-0.5 text-xs ${files.length ? "border-ink bg-ink text-paper" : "border-bronze text-bronze"}`}>{files.length ? "Primit" : "Lipsește"}</span>
              </span>
              <ul className="space-y-2">
                {files.map((f) => (
                  <li key={f.id} className="text-ink-soft flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span>
                      {downloadName(c.items, c.files, f)} · {formatSize(f.size)} · {fmtDateTime(f.uploadedAt)}
                    </span>
                    <button type="button" className={`${SMALL} text-ink`} disabled={busyFile !== null} onClick={() => download(f)}>
                      {busyFile === f.id ? "Se descarcă…" : "Descarcă"}
                    </button>
                    <button type="button" className={`${SMALL} text-bronze`} onClick={() => setDialog({ t: "file", file: f })}>
                      Șterge
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={BUTTON_LINE} onClick={reload}>
          Actualizează lista
        </button>
        <button type="button" className={BUTTON_LINE} onClick={() => setDialog({ t: "regen" })}>
          Link nou
        </button>
        <button type="button" className={BUTTON_DANGER} onClick={() => setDialog({ t: "delete" })}>
          Șterge definitiv
        </button>
      </div>
      <Link className="text-ink inline-block text-sm underline underline-offset-4" href="/admin/">
        ← Înapoi la panou
      </Link>

      {dialog?.t === "regen" && (
        <Confirm title="Generezi un link nou?" confirmLabel="Generează" onCancel={() => setDialog(null)} onConfirm={run(async () => { setLink(await regenerateCollection(c.id)); reload(); })}>
          <p>Linkul trimis până acum nu mai merge. Documentele primite rămân.</p>
        </Confirm>
      )}
      {dialog?.t === "file" && (
        <Confirm title="Ștergi fișierul?" confirmLabel="Șterge fișierul" danger onCancel={() => setDialog(null)} onConfirm={run(async () => { await deleteCollectedFile(c.id, dialog.file.id).catch(ignoreMissing); reload(); })}>
          <p>
            Se șterge definitiv <strong>{downloadName(c.items, c.files, dialog.file)}</strong>. Nu se poate anula.
          </p>
        </Confirm>
      )}
      {dialog?.t === "delete" && (
        <Confirm title="Ștergi cererea și documentele?" confirmLabel="Șterge tot" danger onCancel={() => setDialog(null)} onConfirm={run(async () => { await deleteCollection(c.id); router.push("/admin/"); })}>
          <p>
            Se șterg definitiv cererea pentru <strong>{c.propertyTitle}</strong> și toate fișierele primite ({c.files.length}). Descarcă-le înainte dacă ai nevoie de ele. Nu se poate anula.
          </p>
        </Confirm>
      )}
    </div>
  );
}

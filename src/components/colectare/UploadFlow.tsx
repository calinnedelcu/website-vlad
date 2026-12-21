"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, apiAvailable, getUpload, removeUpload, sendUpload } from "../../lib/api";
import { FILE_TYPES, MAX_FILE_BYTES, sniffType, type CollectedFile, type UploadInfo } from "../../lib/colectare";
import { formatSize } from "../../lib/size";

const ACCEPT = Object.keys(FILE_TYPES).join(",");
/** The link or its limits are used up: the next files would fail the same way. */
const STOP = new Set(["link_invalid", "link_expirat", "limita", "prea_multe", "retea"]);
const messageOf = (e: unknown): string => (e instanceof ApiError ? e.mesaj : "A apărut o eroare. Încearcă din nou.");

export function UploadFlow() {
  const token = useSearchParams().get("t") ?? "";
  const [info, setInfo] = useState<UploadInfo | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  /** The paper being worked on, and what the page says about it. */
  const [busy, setBusy] = useState<{ item: number; text: string } | null>(null);
  const [error, setError] = useState<{ item: number; text: string } | null>(null);

  useEffect(() => {
    let off = false;
    const load = apiAvailable()
      ? getUpload(token || "-") // without a token the Worker answers "invalid link", like for a wrong one
      : Promise.reject(new ApiError(0, "indisponibil", "Trimiterea documentelor nu este disponibilă momentan. Scrie-i lui Vlad."));
    load.then(
      (i) => !off && setInfo(i),
      (e) => !off && setFatal(messageOf(e)),
    );
    return () => {
      off = true;
    };
  }, [token]);

  if (fatal) {
    return (
      <div role="alert">
        <h1 className="display-md text-ink">Nu putem deschide lista</h1>
        <p className="text-ink-soft mt-4">{fatal}</p>
      </div>
    );
  }
  if (!info) return <p role="status">Se încarcă lista…</p>;

  const setFiles = (change: (files: CollectedFile[]) => CollectedFile[]) => setInfo((i) => i && { ...i, files: change(i.files) });

  const add = async (item: number, picked: File[]) => {
    setError(null);
    const failed: string[] = [];
    for (const [n, file] of picked.entries()) {
      setBusy({ item, text: picked.length > 1 ? `Se trimite ${n + 1} din ${picked.length}…` : "Se trimite…" });
      try {
        if (file.size > MAX_FILE_BYTES) throw new ApiError(413, "prea_mare", "Fișierul are peste 15 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const type = sniffType(bytes);
        if (!type) throw new ApiError(400, "tip_nepermis", "Trimite o poză (JPG, PNG) sau un PDF.");
        const saved = await sendUpload(token, item, bytes, type);
        setFiles((files) => [...files, saved]);
      } catch (e) {
        failed.push(`${file.name}: ${messageOf(e)}`);
        if (e instanceof ApiError && STOP.has(e.code)) {
          // The file may have arrived and only the answer got lost, so ask what is there before the owner sends it again.
          if (e.code === "retea") await getUpload(token).then(setInfo, () => undefined);
          break;
        }
      }
    }
    setBusy(null);
    if (failed.length) setError({ item, text: failed.join(" ") });
  };

  const remove = async (file: CollectedFile) => {
    setError(null);
    setBusy({ item: file.item, text: "Se șterge…" });
    try {
      await removeUpload(token, file.id).catch((e) => {
        // Vlad may have removed it already.
        if (!(e instanceof ApiError && e.code === "not_found")) throw e;
      });
      setFiles((files) => files.filter((f) => f.id !== file.id));
    } catch (e) {
      setError({ item: file.item, text: messageOf(e) });
    } finally {
      setBusy(null);
    }
  };

  const received = new Set(info.files.map((f) => f.item)).size;
  return (
    <div className="space-y-8">
      <header>
        <h1 className="display-md text-ink">Trimite documentele</h1>
        <p className="text-ink mt-3">{info.propertyTitle}</p>
        <p className="text-ink-soft mt-3 text-sm">
          Fotografiază fiecare document sau alege-l din telefon. Merg poze și PDF-uri de cel mult 15 MB. Poți închide pagina și reveni mai târziu cu același link.
        </p>
      </header>
      <p className="text-ink font-medium" role="status">
        {received === info.items.length ? "Am primit toate documentele. Mulțumim!" : `${received} din ${info.items.length} documente trimise`}
      </p>
      <ul className="divide-line border-line divide-y border-y">
        {info.items.map((name, item) => {
          const files = info.files.filter((f) => f.item === item);
          return (
            <li key={name} className="space-y-3 py-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink">{name}</span>
                <label className={`border-ink shrink-0 cursor-pointer border px-4 py-3 text-sm focus-within:outline-2 focus-within:outline-offset-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 ${files.length ? "text-ink" : "bg-ink text-paper"}`}>
                  {files.length ? "Mai adaugă" : "Adaugă"}
                  <input
                    type="file"
                    multiple
                    accept={ACCEPT}
                    aria-label={`Adaugă ${name}`}
                    className="sr-only"
                    disabled={busy !== null}
                    onChange={(e) => {
                      const picked = [...(e.target.files ?? [])];
                      e.target.value = "";
                      if (picked.length) add(item, picked);
                    }}
                  />
                </label>
              </div>
              {files.map((f, n) => (
                <p key={f.id} className="text-ink-soft flex flex-wrap items-center justify-between gap-x-4 text-sm">
                  <span>
                    ✓ Trimis: {f.type === "application/pdf" ? "PDF" : "poza"} {n + 1}, {formatSize(f.size)}
                  </span>
                  <button type="button" className="py-2 underline underline-offset-4 disabled:opacity-40" disabled={busy !== null} aria-label={`Șterge fișierul ${n + 1} de la ${name}`} onClick={() => remove(f)}>
                    Șterge
                  </button>
                </p>
              ))}
              {busy?.item === item && <p className="text-ink-soft text-sm" role="status">{busy.text}</p>}
              {error?.item === item && <p className="text-bronze text-sm" role="alert">{error.text}</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-muted text-sm">
        Documentele ajung doar la Vlad Nedelcu și la agenție. Vezi{" "}
        <Link href="/confidentialitate/" target="_blank" className="link-underline">
          cum le păstrăm
        </Link>
        .
      </p>
    </div>
  );
}

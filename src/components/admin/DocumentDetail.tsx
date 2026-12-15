"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ApiError, cancelDocument, deleteDocument, deleteRequest, getDocument, regenerateLink, uploadContractFile, type SignerLink } from "../../lib/api";
import type { SignerRole } from "../../lib/documente";
import { useAdmin } from "./AdminShell";
import { AgencySign } from "./AgencySign";
import { Confirm } from "./Confirm";
import { checkContractFile, readFile } from "./contractFile";
import { Badges } from "./DocumentList";
import { fileBase } from "./export";
import { saveBytes } from "../../lib/pdf/input";
import { loadOriginal, loadSignatures, makePdf, pdfErrorMessage } from "./files";
import { LinkCard } from "./LinkCard";
import { dealLabel, ignoreMissing, KIND_LABEL, ROLE_LABEL } from "./state";
import { BUTTON, BUTTON_DANGER, BUTTON_LINE, fmtDateTime } from "./ui";
import { useLoad } from "./useLoad";

type Dialog = { t: "cancel" } | { t: "delete" } | { t: "regen"; role: SignerRole };

export function DocumentDetail() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const { fail } = useAdmin();
  const load = useCallback(() => (id ? getDocument(id) : Promise.reject(new ApiError(404, "not_found", "Documentul nu există."))).then((doc) => ({ doc, now: Date.now() })), [id]);
  const { data, error, reload } = useLoad(load);
  const d = data?.doc;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [links, setLinks] = useState<Partial<Record<SignerRole, SignerLink>>>({});
  const [pdfBusy, setPdfBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [agencyOpen, setAgencyOpen] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  if (error) return <p className="text-bronze" role="alert">{error}</p>;
  if (!d) return <p role="status">Se încarcă…</p>;

  const title = `${KIND_LABEL[d.kind]}, ${d.propertyTitle}`;
  const open = d.status === "trimis" || d.status === "partial";
  const clientPhone = d.signers.find((s) => s.role === "client")?.fields.telefon;
  const dealRows = Object.entries(d.dealFields).filter(([, v]) => v);

  const download = async () => {
    setPdfBusy(true);
    setActionError(null);
    try {
      saveBytes(`${fileBase(d)}.pdf`, await makePdf(d, await loadSignatures(d), await loadOriginal(d)), "application/pdf");
    } catch (e) {
      setActionError(e instanceof ApiError ? fail(e) : pdfErrorMessage(e));
    } finally {
      setPdfBusy(false);
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploadBusy(true);
    setUploadError(null);
    try {
      const bytes = await readFile(file);
      const check = await checkContractFile(bytes);
      if (!check.ok) return setUploadError(check.message);
      if (check.sha256 !== d.dealFields.fileSha256) return setUploadError("Alege exact fișierul folosit la crearea documentului.");
      await uploadContractFile(d.documentId, bytes);
      reload();
    } catch (e) {
      setUploadError(fail(e));
    } finally {
      setUploadBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow text-muted">{KIND_LABEL[d.kind]}</p>
        <h1 className="display-md text-ink mt-2">{d.propertyTitle}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Badges doc={d} />
          <span className="text-muted text-sm">Creat {fmtDateTime(d.createdAt)}</span>
          {d.cancelledAt && <span className="text-muted text-sm">Anulat {fmtDateTime(d.cancelledAt)}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {d.status === "semnat" && d.kind === "contract_proprietar" && !d.fileUploaded && (
          <p className="text-muted self-center text-sm">Fișierul contractului nu e încă încărcat.</p>
        )}
        {d.status === "semnat" && (d.kind !== "contract_proprietar" || d.fileUploaded) && (
          <button type="button" className={BUTTON} onClick={download} disabled={pdfBusy}>
            {pdfBusy ? "Se pregătește PDF-ul…" : "Descarcă PDF"}
          </button>
        )}
        {open && (
          <button type="button" className={BUTTON_LINE} onClick={() => setDialog({ t: "cancel" })}>
            Anulează documentul
          </button>
        )}
        <button type="button" className={BUTTON_DANGER} onClick={() => setDialog({ t: "delete" })}>
          Șterge definitiv
        </button>
      </div>
      {actionError && (
        <p className="text-bronze" role="alert">
          {actionError}
        </p>
      )}

      {d.kind === "contract_proprietar" && !d.fileUploaded && d.status !== "anulat" && (
        <section className="border-bronze space-y-2 border p-4">
          <label className="text-ink block text-sm">
            Încarcă fișierul contractului
            <input
              type="file"
              accept="application/pdf"
              className="mt-2 block text-sm"
              disabled={uploadBusy}
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {uploadBusy && <p role="status" className="text-muted text-sm">Se încarcă fișierul…</p>}
          {uploadError && (
            <p className="text-bronze text-sm" role="alert">
              {uploadError}
            </p>
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-ink text-lg">Semnatari</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {d.signers.map((s) => {
            const fresh = links[s.role];
            const expired = new Date(s.expiresAt).getTime() < data.now;
            // The agency signs here in the admin: it has no link to show, expire or regenerate.
            const agency = s.role === "agentie";
            return (
              <div key={s.id} className="border-line space-y-3 border p-4">
                <p className="text-ink font-medium">
                  {ROLE_LABEL[s.role]}
                  {s.fields.nume ? `: ${s.fields.nume}` : ""}
                </p>
                {s.state === "signed" ? (
                  <p className="text-ink-soft text-sm">
                    Semnat {s.signedAt ? fmtDateTime(s.signedAt) : ""}
                    <br />
                    IP: {s.ip ?? "necunoscut"}
                  </p>
                ) : d.status === "anulat" ? null : agency ? (
                  d.fileUploaded && (
                    <button type="button" className={BUTTON} onClick={() => setAgencyOpen((o) => !o)}>
                      Semnează ca agenție
                    </button>
                  )
                ) : (
                  <p className={`text-sm ${expired ? "text-bronze" : "text-ink-soft"}`}>
                    {expired ? "Linkul a expirat" : `Linkul e valabil până la ${fmtDateTime(s.expiresAt)}`}
                  </p>
                )}
                <dl className="text-ink-soft grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  {Object.entries(s.fields).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">{dealLabelOrField(k)}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                {agency && agencyOpen && s.state === "unused" && d.status !== "anulat" && (
                  <AgencySign
                    doc={d}
                    onSigned={() => {
                      setAgencyOpen(false);
                      reload();
                    }}
                  />
                )}
                {!agency && (s.state === "unused" ? d.status !== "anulat" : d.status === "semnat") && (
                  <button type="button" className={BUTTON_LINE} onClick={() => setDialog({ t: "regen", role: s.role })}>
                    {s.state === "unused" ? "Generează link nou" : "Link nou pentru descărcarea copiei"}
                  </button>
                )}
                {!agency && fresh && d.status !== "anulat" && (
                  <LinkCard kind={d.kind} download={s.state === "signed"} role={fresh.role} token={fresh.token} expiresAt={fresh.expiresAt} propertyTitle={d.propertyTitle} phone={s.fields.telefon ?? (s.role === "client" ? clientPhone : undefined)} />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {dealRows.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-ink text-lg">Datele documentului</h2>
          <dl className="text-ink-soft grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[minmax(12rem,auto)_1fr]">
            {dealRows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{dealLabel(k)}</dt>
                <dd className="whitespace-pre-line">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <Link href="/admin/" className="text-sm underline underline-offset-4">
        ← Înapoi la panou
      </Link>

      {dialog?.t === "cancel" && (
        <Confirm
          title="Anulezi documentul?"
          confirmLabel="Anulează documentul"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await cancelDocument(d.documentId);
            } catch (e) {
              return fail(e);
            }
            setDialog(null);
            reload();
          }}
        >
          <p>
            Linkurile trimise pentru <strong>{title}</strong> nu vor mai funcționa. Documentul rămâne în listă, marcat „Anulat”.
          </p>
        </Confirm>
      )}
      {dialog?.t === "regen" && (
        <Confirm
          title="Generezi un link nou?"
          confirmLabel="Generează link nou"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            try {
              const l = await regenerateLink(d.documentId, dialog.role);
              setLinks((v) => ({ ...v, [dialog.role]: l }));
            } catch (e) {
              return fail(e);
            }
            setDialog(null);
            reload();
          }}
        >
          <p>
            Linkul vechi al părții <strong>{ROLE_LABEL[dialog.role].toLowerCase()}</strong> nu va mai funcționa. Noul link se afișează o singură dată, imediat după.
          </p>
          {d.signers.find((x) => x.role === dialog.role)?.state === "signed" && (
            <p>Partea a semnat deja. Noul link servește doar la descărcarea documentului semnat (copia), nu permite o a doua semnare.</p>
          )}
        </Confirm>
      )}
      {dialog?.t === "delete" && (
        <Confirm
          title="Ștergi documentul?"
          confirmLabel="Șterge definitiv"
          danger
          option={d.requestId ? "Șterge și cererea clientului din care provine (nume, telefon, email, mesaj)" : undefined}
          onCancel={() => setDialog(null)}
          onConfirm={async (alsoRequest) => {
            try {
              // 404 = already deleted by an earlier attempt; carry on so the linked request is still removed.
              await deleteDocument(d.documentId).catch(ignoreMissing);
              if (alsoRequest && d.requestId) await deleteRequest(d.requestId).catch(ignoreMissing);
            } catch (e) {
              return fail(e);
            }
            router.push("/admin/");
          }}
        >
          <p>
            Se șterg definitiv <strong>{title}</strong>, datele semnatarilor și semnăturile. Nu se poate anula.
          </p>
          {d.requestId && <p>Documentul vine dintr-o cerere. Dacă nu bifezi mai jos, cererea (cu telefonul și emailul clientului) rămâne în sistem.</p>}
        </Confirm>
      )}
    </div>
  );
}

const FIELD_LABEL: Record<string, string> = {
  nume: "Nume",
  dataNasterii: "Data nașterii",
  cnp: "CNP",
  actIdentitate: "Act de identitate",
  cetatenie: "Cetățenie",
  domiciliu: "Domiciliu",
  telefon: "Telefon",
  email: "Email",
  sursa: "Sursa",
};
const dealLabelOrField = (k: string): string => FIELD_LABEL[k] ?? k;

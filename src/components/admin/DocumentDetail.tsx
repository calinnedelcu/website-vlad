"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ApiError, cancelDocument, deleteDocument, deleteRequest, getDocument, regenerateLink, uploadContractFile, type SignerLink } from "../../lib/api";
import type { SignerRole } from "../../lib/documente";
import { useAdmin } from "./AdminShell";
import { AgencySign } from "./AgencySign";
import { Confirm } from "./Confirm";
import { checkContractFile, readFile } from "./contractFile";
import { Badges } from "./DocumentList";
import { Fold } from "./Fold";
import { fileBase } from "./export";
import { saveBytes } from "../../lib/pdf/input";
import { loadOriginal, loadSignatures, makePdf, pdfErrorMessage } from "./files";
import { LinkCard } from "./LinkCard";
import { Menu } from "./Menu";
import { coverOf } from "./PropertyPhoto";
import { SignatureLine } from "./SignatureLines";
import { dealLabel, ignoreMissing, KIND_LABEL, ROLE_LABEL } from "./state";
import { PdfPicker } from "./PdfPicker";
import { ACTION, BOTTOM_BAR, BUTTON, fmtDateTime, fmtWhen, MENU_ITEM } from "./ui";
import { useLoad } from "./useLoad";

type Dialog = { t: "cancel" } | { t: "delete" } | { t: "regen"; role: SignerRole };

/** The signing panel and a new link (shown only once) open below the fold on phones. */
const showPanel = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: "start" });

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

  if (!d) return error ? <p className="text-bronze" role="alert">{error}</p> : <p role="status">Se încarcă…</p>;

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

  const cover = coverOf(d.propertySlug);
  const hasFile = d.kind !== "contract_proprietar" || d.fileUploaded;
  const canSign = open && hasFile && d.signers.some((s) => s.role === "agentie" && s.state === "unused");
  const canDownload = d.status === "semnat" && hasFile;

  return (
    <div className="space-y-10">
      <div className={cover ? "grid gap-x-12 gap-y-6 md:grid-cols-[1.2fr_1fr]" : ""}>
        {cover && (
          <div aria-hidden className="bg-paper-deep relative -mx-5 -mt-8 h-52 md:order-2 md:m-0 md:h-72">
            <Image src={cover} alt="" fill priority sizes="(min-width: 48rem) 32rem, 100vw" className="object-cover" />
          </div>
        )}
        <div>
          <div className="flex items-start justify-between gap-4">
            <p className="text-muted py-2 text-sm">
              {KIND_LABEL[d.kind]} · {fmtWhen(d.createdAt)}
            </p>
            <Menu label="Mai multe ⋯">
              {open && (
                <button type="button" className={MENU_ITEM} onClick={() => setDialog({ t: "cancel" })}>
                  Anulează documentul
                </button>
              )}
              <button type="button" className={MENU_ITEM} onClick={() => setDialog({ t: "delete" })}>
                Șterge definitiv
              </button>
            </Menu>
          </div>
          <h1 className="display-md text-ink">{d.propertyTitle}</h1>
          <div className="mt-3">
            <Badges doc={d} />
          </div>
          {d.cancelledAt && <p className="text-muted mt-1 text-sm">Anulat {fmtDateTime(d.cancelledAt)}</p>}

          <section aria-label="Semnatari" className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8">
            {d.signers.map((s) => {
              const signed = s.state === "signed";
              // The agency signs here in the admin: it has no link to show, expire or regenerate.
              const agency = s.role === "agentie";
              const expired = new Date(s.expiresAt).getTime() < data.now;
              return (
                <div key={s.id} className="min-w-0 text-sm">
                  <SignatureLine signed={signed} className="mb-2 h-11" />
                  <p className={`text-base break-words ${signed ? "text-ink" : "text-bronze"}`}>{s.fields.nume ?? ROLE_LABEL[s.role]}</p>
                  <p className="text-muted">
                    {s.fields.nume && `${ROLE_LABEL[s.role]} · `}
                    {signed ? (s.signedAt ? fmtWhen(s.signedAt) : "semnat") : "nesemnat"}
                  </p>
                  {!signed && !agency && d.status !== "anulat" && (
                    <p className={expired ? "text-bronze" : "text-muted"}>{expired ? "Linkul a expirat" : `Link valabil până la ${fmtDateTime(s.expiresAt)}`}</p>
                  )}
                  {!agency && (signed ? d.status === "semnat" : d.status !== "anulat") && (
                    <button type="button" className={`${ACTION} text-left`} onClick={() => setDialog({ t: "regen", role: s.role })}>
                      {signed ? "Link nou pentru copie" : "Generează link nou"}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      </div>

      {d.status !== "anulat" &&
        d.signers.map((s) => {
          const fresh = links[s.role];
          return (
            fresh && (
              <div key={fresh.token} ref={showPanel}>
                <LinkCard kind={d.kind} download={s.state === "signed"} role={fresh.role} token={fresh.token} expiresAt={fresh.expiresAt} phone={s.fields.telefon ?? (s.role === "client" ? clientPhone : undefined)} />
              </div>
            )
          );
        })}

      {d.kind === "contract_proprietar" && !d.fileUploaded && d.status !== "anulat" && (
        <section className="border-bronze space-y-2 border p-4">
          <PdfPicker label="Fișierul contractului nu e încă încărcat" disabled={uploadBusy} onPick={(f) => void upload(f)} />
          {uploadBusy && <p role="status" className="text-muted text-sm">Se încarcă fișierul…</p>}
          {uploadError && (
            <p className="text-bronze text-sm" role="alert">
              {uploadError}
            </p>
          )}
        </section>
      )}

      {/* A failed reload must not hide a new link: it is shown only once. */}
      {(actionError ?? error) && (
        <p className="text-bronze" role="alert">
          {actionError ?? error}
        </p>
      )}
      {canSign && agencyOpen && (
        <div ref={showPanel}>
          <AgencySign
            doc={d}
            onSigned={() => {
              setAgencyOpen(false);
              reload();
            }}
          />
          <button type="button" className={`${ACTION} mt-2`} onClick={() => setAgencyOpen(false)}>
            Închide fără să semnezi
          </button>
        </div>
      )}
      {((canSign && !agencyOpen) || canDownload) && (
        <div className={BOTTOM_BAR}>
          {canSign ? (
            <button type="button" className={BUTTON} onClick={() => setAgencyOpen(true)}>
              Semnează ca agenție
            </button>
          ) : (
            <button type="button" className={BUTTON} onClick={download} disabled={pdfBusy}>
              {pdfBusy ? "Se pregătește PDF-ul…" : "Descarcă PDF"}
            </button>
          )}
        </div>
      )}

      <section aria-label="Date" className="border-line border-t">
        {d.signers.map((s) => (
          <Fold key={s.id} title={DATA_TITLE[s.role]}>
            <DataList
              rows={[
                ...Object.entries(s.fields).map(([k, v]): [string, string] => [FIELD_LABEL[k] ?? k, v]),
                ...(s.state === "signed" ? ([["Semnat", s.signedAt ? fmtDateTime(s.signedAt) : ""], ["IP", s.ip ?? "necunoscut"]] as [string, string][]) : []),
              ]}
            />
          </Fold>
        ))}
        {dealRows.length > 0 && (
          <Fold title="Datele documentului">
            <DataList rows={dealRows.map(([k, v]) => [dealLabel(k), v])} />
          </Fold>
        )}
      </section>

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
  acordDate: "Acordul pentru prelucrarea datelor",
  acordPromovare: "Acordul pentru promovare",
  adresa: "Adresa proprietății",
  pret: "Preț (EUR)",
  moneda: "Moneda plății",
  modalitatePlata: "Modalitatea de plată",
  imprumut: "Detalii despre împrumut",
  zileContract: "Termen contract (zile)",
  dataOferta: "Data ofertei",
  bunuri: "Bunuri incluse în preț",
  mentiuni: "Mențiuni",
  argumentare: "Argumentare",
};
const DATA_TITLE: Record<SignerRole, string> = { client: "Datele clientului", proprietar: "Datele proprietarului", agentie: "Datele agenției" };

function DataList({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return <p className="text-muted text-sm">Necompletate încă.</p>;
  return (
    <dl className="grid gap-x-6 text-sm sm:grid-cols-[minmax(12rem,auto)_1fr] sm:gap-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="text-ink-soft mb-3 break-words whitespace-pre-line sm:mb-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

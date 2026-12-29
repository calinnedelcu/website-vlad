"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  apiAvailable,
  base64ToBytes,
  contractFileUrl,
  getContractFile,
  getSign,
  getSignedDocument,
  postSign,
  type SignInfo,
} from "../../lib/api";
import { ACORD, MONEDE, canonicalText, getTemplate, sha256Hex, type DocData, type SignerFields } from "../../lib/documente";
import { dataAzi, OPTIONAL_KEYS, signerFieldsSchema } from "../../lib/documente/schema";
import { FileMismatchError, saveBytes, TemplateVersionError, toPdfInput, verifyOriginal, VERSION_MESSAGE } from "../../lib/pdf/input";
import { formatSize } from "../../lib/size";
import { ContractPreview } from "./ContractPreview";
import { DocumentView } from "./DocumentView";
import { SignatureCanvas, type SignatureValue } from "./SignatureCanvas";
import { signatureOk } from "./signature";
import {
  describeError,
  fieldErrors,
  isTransient,
  nextTransient,
  signatureProblem,
  stateOfInfo,
  submitHint,
  submitOutcome,
  type Terminal,
} from "./state";

type Screen =
  | { s: "loading" }
  | { s: "unavailable" }
  | { s: "terminal"; kind: Terminal; message: string }
  | { s: "form"; info: SignInfo }
  | { s: "waiting" }
  | { s: "complete" }
  | { s: "error"; message: string };

const LABEL: Record<string, string> = {
  nume: "Nume complet",
  dataNasterii: "Data nașterii",
  cnp: "CNP",
  actIdentitate: "Seria și nr. actului de identitate",
  cetatenie: "Cetățenie",
  domiciliu: "Domiciliu",
  telefon: "Telefon",
  email: "Email",
  sursa: "Sursa (de unde ați auzit prima oară de proprietate)",
  acordDate: "Acordul pentru prelucrarea datelor",
  acordPromovare: "Acordul pentru promovare",
  adresa: "Adresa proprietății",
  pret: "Prețul oferit (EUR)",
  moneda: "Moneda în care plătești",
  modalitatePlata: "Modalitatea de plată",
  imprumut: "Detalii despre împrumut",
  zileContract: "În câte zile se încheie contractul de vânzare",
  dataOferta: "Data ofertei",
  bunuri: "Bunuri incluse în preț",
  mentiuni: "Mențiuni",
  argumentare: "Argumentare",
};
/** What to write in a field, from the notes on the agency's paper offer. */
const HINT: Record<string, string> = {
  nume: "Dacă sunteți doi cumpărători, scrie ambele nume.",
  modalitatePlata: "Sume cash, transfer bancar, credit ipotecar, Programul Noua Casă etc.",
  imprumut: "Dacă iei credit pentru restul de plată.",
  bunuri: "Mobila sau aparatele pe care le-ai stabilit cu vânzătorul.",
};
const MULTILINE = new Set(["modalitatePlata", "imprumut", "bunuri", "mentiuni", "argumentare"]);
const WIDE = new Set(["domiciliu", "sursa", "adresa", ...MULTILINE]);
/** Fields answered with one of `ACORD` instead of typed. */
const QUESTION: Record<string, string> = {
  acordDate:
    "Sunteți de acord cu prelucrarea și stocarea datelor cu caracter personal în scopul realizării contractului de reprezentare exclusivă, în scopuri statistice și de marketing, pentru evaluare?",
  acordPromovare:
    "Sunteți de acord cu utilizarea anumitor date cu caracter personal în scopul promovării imobilului pe portaluri imobiliare, în softuri imobiliare și în informări către persoane interesate de imobil?",
};
const AUTO = { nume: "name", telefon: "tel", email: "email", domiciliu: "street-address" };
const INPUT = "border-line bg-paper text-ink mt-1 block w-full border px-3 py-3 text-base";
const LINK_BUTTON = "text-ink text-sm underline underline-offset-4 disabled:opacity-40";
const BUTTON = "bg-ink text-paper px-7 py-4 text-sm transition-opacity duration-300 hover:opacity-85 disabled:opacity-40";

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status">
      <h1 className="display-md text-ink">{title}</h1>
      <div className="text-ink-soft mt-4 space-y-4">{children}</div>
    </div>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function SignFlow() {
  const token = useSearchParams().get("t");
  const [screen, setScreen] = useState<Screen>({ s: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!apiAvailable()) return setScreen({ s: "unavailable" });
      if (!token) return setScreen({ s: "terminal", kind: "invalid", message: describeError(new ApiError(404, "link_invalid", "")).message });
      try {
        const info = await getSign(token);
        if (cancelled) return;
        const next = stateOfInfo(info);
        if (next === "form" && info.templateVersion !== getTemplate(info.kind).version) {
          return setScreen({ s: "terminal", kind: "invalid", message: VERSION_MESSAGE });
        }
        setScreen(next === "form" ? { s: "form", info } : { s: next });
      } catch (e) {
        if (cancelled) return;
        const d = describeError(e);
        setScreen(d.terminal ? { s: "terminal", kind: d.terminal, message: d.message } : { s: "error", message: d.message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  switch (screen.s) {
    case "loading":
      return <p role="status">Se încarcă documentul…</p>;
    case "unavailable":
      return (
        <Panel title="Indisponibil">
          <p>Semnarea online nu este disponibilă momentan. Scrie-i lui Vlad.</p>
        </Panel>
      );
    case "terminal": {
      const title = { invalid: "Link invalid", expired: "Link expirat", cancelled: "Document anulat", signed: "Deja semnat" }[screen.kind];
      return (
        <Panel title={title}>
          <p>{screen.message}</p>
        </Panel>
      );
    }
    case "error":
      return (
        <Panel title="Ceva n-a mers">
          <p>{screen.message}</p>
          <button type="button" className={BUTTON} onClick={() => window.location.reload()}>
            Reîncarcă pagina
          </button>
        </Panel>
      );
    case "waiting":
      return (
        <Panel title="Semnat">
          <p>Mulțumim! Documentul e complet după ce semnează și cealaltă parte.</p>
          <Download token={token!} complete={false} />
        </Panel>
      );
    case "complete":
      return (
        <Panel title="Document complet">
          <p>Toate părțile au semnat. Poți descărca documentul semnat.</p>
          <Download token={token!} complete />
        </Panel>
      );
    case "form":
      return <Form token={token!} info={screen.info} onDone={setScreen} />;
  }
}

/** The uploaded contract, checked against the hash that gets signed. */
async function loadContract(token: string, sha256: string): Promise<Uint8Array> {
  const bytes = await getContractFile(token);
  await verifyOriginal(bytes, sha256);
  return bytes;
}

/** Downloads the document as it is now: final once everyone signed, otherwise marked as still being signed. */
function Download({ token, complete }: { token: string; complete: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const doc = await getSignedDocument(token);
      const { renderPdf } = await import("../../lib/pdf/render");
      const signatures = Object.fromEntries(Object.entries(doc.signatures).map(([r, b64]) => [r, base64ToBytes(b64)]));
      const { data, evidence, withheld } = toPdfInput(doc);
      const original = doc.kind === "contract_proprietar" ? await loadContract(token, doc.deal.fileSha256) : undefined;
      const pdf = await renderPdf(data, evidence, signatures, withheld, original);
      saveBytes(doc.status === "semnat" ? "document-semnat.pdf" : "document-in-curs-de-semnare.pdf", pdf, "application/pdf");
    } catch (e) {
      setError(e instanceof ApiError ? describeError(e).message : e instanceof TemplateVersionError || e instanceof FileMismatchError ? e.message : "Nu am putut crea PDF-ul. Încearcă din nou.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <button type="button" className={complete ? BUTTON : LINK_BUTTON} onClick={download} disabled={busy}>
        {busy ? "Se pregătește…" : complete ? "Descarcă documentul semnat" : "Descarcă documentul (în curs de semnare)"}
      </button>
      {error && <p className="text-bronze" role="alert">{error}</p>}
    </div>
  );
}

function Form({ token, info, onDone }: { token: string; info: SignInfo; onDone: (s: Screen) => void }) {
  const template = useMemo(() => getTemplate(info.kind), [info.kind]);
  const [typed, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.signerKeys.map((k) => [k, info.fields[k] ?? ""])),
  );
  const [consent, setConsent] = useState(false);
  const [readContract, setReadContract] = useState(false);
  const [sig, setSig] = useState<SignatureValue>({ png: null, points: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const inflight = useRef(false);
  // An earlier POST failed transiently (network/5xx): a later 409 deja_semnat then means that one was stored.
  const transient = useRef(false);

  // The offer is dated the day it is signed, even if the page was opened earlier.
  const values = "dataOferta" in typed ? { ...typed, dataOferta: dataAzi() } : typed;
  // `sursa` is optional and the schema rejects an empty string, so an empty one is left out.
  const payload = Object.fromEntries(Object.entries(values).filter(([k, v]) => k !== "sursa" || v.trim() !== ""));
  const parsed = signerFieldsSchema(info.kind, info.role).safeParse(payload);
  const data: DocData = {
    template,
    deal: info.deal,
    signers: { [info.role]: (parsed.success ? parsed.data : values) as unknown as SignerFields },
  };
  const errors = parsed.success ? {} : fieldErrors(parsed.error.issues);
  const sigProblem = signatureProblem(sig.points, sig.png);
  const firstBad = template.signerKeys.find((k) => errors[k]);
  const isContract = info.kind === "contract_proprietar";
  const isOffer = info.kind === "oferta_cumparare";
  const loadFile = useCallback(() => loadContract(token, info.deal.fileSha256), [token, info.deal.fileSha256]);
  const hint = submitHint({
    invalidField: firstBad ? LABEL[firstBad] : null,
    consent,
    points: sig.points,
    png: sig.png,
    readContract: isContract ? readContract : undefined,
  });
  const ready = parsed.success && consent && (!isContract || readContract) && signatureOk(sig.points, sig.png) && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.success || !sig.png || !ready || inflight.current) return;
    inflight.current = true;
    let earlier = transient.current; // an earlier POST failed transiently
    setBusy(true);
    setError(null);
    try {
      const textSha256 = await sha256Hex(canonicalText(data, info.role));
      const body = { fields: parsed.data as Record<string, string>, consent: true as const, signaturePng: sig.png, points: sig.points, textSha256 };
      let complete = false;
      for (let attempt = 0; ; attempt++) {
        try {
          complete = (await postSign(token, body)).complete;
          break;
        } catch (e) {
          if (!isTransient(e)) throw e;
          earlier = true;
          if (attempt > 0) throw e;
          await sleep(1500);
        }
      }
      onDone({ s: complete ? "complete" : "waiting" });
    } catch (err) {
      const o = submitOutcome(err, earlier);
      transient.current = nextTransient(earlier, err); // a 4xx means nothing of ours was stored
      if (o.kind === "success") {
        const complete = await getSign(token).then((i) => i.complete, () => false);
        onDone({ s: complete ? "complete" : "waiting" });
      } else if (o.kind === "terminal") onDone({ s: "terminal", kind: o.terminal, message: o.message });
      else setError(o.message);
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };

  const consentText =
    info.kind === "fisa_vizionare"
      ? "Am luat la cunoștință și sunt de acord cu prelucrarea datelor mele cu caracter personal, conform textului de mai sus (GDPR)."
      : "Am citit și sunt de acord cu termenii.";

  if (isContract && !info.fileReady) {
    return (
      <Panel title="Documentul nu este încă pregătit">
        <p>Contractul nu a fost încă încărcat. Încearcă mai târziu.</p>
      </Panel>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <div>
        <p className="eyebrow text-muted">Semnare document</p>
        <h1 className="display-md text-ink mt-3">{template.title}</h1>
        {info.propertyTitle && <p className="text-ink mt-2">Proprietatea: {info.propertyTitle}</p>}
        <p className="text-ink-soft mt-3">Completează {isOffer ? "condițiile ofertei" : "datele tale"}, citește documentul și semnează cu degetul.</p>
      </div>

      {isContract && <ContractPreview load={loadFile} />}
      {isContract && (
        <div className="border-line space-y-3 border p-4">
          <a href={contractFileUrl(token)} target="_blank" rel="noopener" className="text-ink underline underline-offset-4">
            Deschide contractul (PDF)
          </a>
          <p className="text-muted text-sm">{formatSize(Number(info.deal.fileSize))}</p>
          <label className="text-ink flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 size-5 shrink-0" checked={readContract} disabled={busy} onChange={(e) => setReadContract(e.target.checked)} />
            Am citit contractul
          </label>
        </div>
      )}

      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        {template.signerKeys.filter((k) => !(k in QUESTION) && k !== "dataOferta").map((k) => {
          const msg = touched[k] ? errors[k] : undefined;
          const hint = isOffer ? HINT[k] : undefined;
          const field = {
            className: `${INPUT} ${msg ? "border-bronze" : ""}`,
            required: !OPTIONAL_KEYS.has(k),
            "aria-invalid": msg ? (true as const) : undefined,
            "aria-describedby": [hint && `hint-${k}`, msg && `err-${k}`].filter(Boolean).join(" ") || undefined,
            value: values[k],
            onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value })),
            onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
          };
          return (
            <label key={k} className={`text-ink-soft text-sm ${WIDE.has(k) ? "sm:col-span-2" : ""}`}>
              {LABEL[k]}
              {OPTIONAL_KEYS.has(k) ? " (opțional)" : ""}
              {k === "moneda" ? (
                <select {...field}>
                  <option value="">Alege</option>
                  {MONEDE.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              ) : MULTILINE.has(k) ? (
                <textarea {...field} rows={3} />
              ) : (
                <input
                  {...field}
                  type={k === "dataNasterii" ? "date" : k === "email" ? "email" : k === "telefon" ? "tel" : "text"}
                  autoComplete={(AUTO as Record<string, string>)[k] ?? "off"}
                  inputMode={k === "cnp" || k === "pret" || k === "zileContract" ? "numeric" : undefined}
                />
              )}
              {hint && (
                <span id={`hint-${k}`} className="text-muted mt-1 block text-sm">
                  {hint}
                </span>
              )}
              {msg && (
                <span id={`err-${k}`} className="text-bronze mt-1 block text-sm">
                  {msg}
                </span>
              )}
            </label>
          );
        })}
        {template.signerKeys.filter((k) => k in QUESTION).map((k) => {
          const msg = touched[k] ? errors[k] : undefined;
          return (
            <fieldset key={k} className="min-w-0 sm:col-span-2" aria-describedby={msg ? `err-${k}` : undefined}>
              <legend className="text-ink-soft text-sm">{QUESTION[k]}</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {ACORD.map((a) => (
                  <label key={a} className={`text-ink flex cursor-pointer items-center gap-3 border px-4 py-3 text-sm ${msg ? "border-bronze" : "border-line"}`}>
                    <input
                      type="radio"
                      name={k}
                      className="size-5 shrink-0"
                      required
                      checked={values[k] === a}
                      onChange={() => setValues((v) => ({ ...v, [k]: a }))}
                      onBlur={() => setTouched((t) => ({ ...t, [k]: true }))}
                    />
                    {a}
                  </label>
                ))}
              </div>
              {msg && (
                <p id={`err-${k}`} className="text-bronze mt-1 text-sm">
                  {msg}
                </p>
              )}
            </fieldset>
          );
        })}
      </fieldset>

      <div className="space-y-4">
        <DocumentView data={data} role={info.role} />
        {/* An unsigned offer has nothing to download: every clause is the buyer's to fill in. */}
        {!isOffer && <Download token={token} complete={false} />}
      </div>

      <label className="text-ink flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} />
        {consentText}
      </label>

      <div>
        <p className="text-ink-soft mb-2 text-sm">Semnătura ta (desenează cu degetul sau cu mouse-ul)</p>
        <SignatureCanvas onChange={setSig} disabled={busy} />
        {sigProblem && (
          <p className="text-bronze mt-2 text-sm" role="alert">
            {sigProblem}
          </p>
        )}
      </div>

      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={BUTTON} disabled={!ready}>
        {busy ? "Se trimite…" : "Semnează"}
      </button>
      {!busy && hint && <p className="text-muted -mt-4 text-sm">{hint}</p>}
    </form>
  );
}

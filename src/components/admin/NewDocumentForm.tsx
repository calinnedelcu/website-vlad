"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { createDocument, listRequests, uploadContractFile, type SignerLink } from "../../lib/api";
import { getTemplate, type DocKind } from "../../lib/documente";
import { euro, plataLaSemnare } from "../../lib/documente/chirie";
import { dealFieldsSchema, signerFieldsSchema } from "../../lib/documente/schema";
import { formatPrice, properties, type Property } from "../../lib/properties";
import { useAdmin } from "./AdminShell";
import { checkContractFile, readFile } from "./contractFile";
import { LinkCard } from "./LinkCard";
import { dealLabel, KIND_LABEL, kindForRequest, matches, prefillDeal, propertiesForKind } from "./state";
import { PdfPicker } from "./PdfPicker";
import { BUTTON, BUTTON_LINE, INPUT } from "./ui";
import { useLoad } from "./useLoad";

const KINDS: DocKind[] = ["rezervare_vanzare", "rezervare_inchiriere", "contract_inchiriere", "fisa_vizionare", "contract_proprietar"];
const WIDE = new Set(["adresa", "observatii", "iban", "titularCont", "sursaPlata"]);
/** Suggestions for the payment source; Vlad can still type anything. */
const SURSA_PLATA = ["surse proprii", "credit imobiliar", "parte din surse proprii, parte din credit imobiliar"];
/** What the agency's Word contract has filled in; Vlad can change each. */
const RENTAL_DEFAULTS: Record<string, string> = { durataLuni: "12", ziuaPlatii: "15", persoaneMax: "2" };
/** Written by `plataLaSemnare`, not typed. */
const RENTAL_COMPUTED = new Set(["chirieLitere", "plataLaSemnare"]);
const OWNER_LABEL: Record<string, string> = { nume: "Numele proprietarului", telefon: "Telefonul proprietarului" };

interface Created {
  kind: DocKind;
  id: string;
  links: SignerLink[];
  title: string;
  clientPhone?: string;
  ownerPhone?: string;
  /** The contract was created but its file did not reach the server. */
  uploadFailed?: boolean;
}

export function NewDocumentForm() {
  const requestId = useSearchParams().get("cerere");
  const { fail } = useAdmin();
  const load = useCallback(
    async () => ({ request: requestId ? ((await listRequests()).find((r) => r.id === requestId) ?? null) : null }),
    [requestId],
  );
  const { data, error } = useLoad(load);

  if (error) return <p className="text-bronze" role="alert">{error}</p>;
  if (!data) return <p role="status">Se încarcă…</p>;
  if (requestId && !data.request) return <p className="text-bronze" role="alert">Cererea nu a fost găsită. Poate a fost ștearsă.</p>;
  return <Form requestId={requestId} request={data.request} fail={fail} />;
}

type Req = Awaited<ReturnType<typeof listRequests>>[number] | null;

function Form({ requestId, request, fail }: { requestId: string | null; request: Req; fail: (e: unknown) => string }) {
  const initialProp = request ? (properties.find((p) => p.slug === request.propertySlug) ?? null) : null;
  const initialKind: DocKind = request ? kindForRequest(request.kind, initialProp?.deal) : "rezervare_vanzare";
  const [kind, setKind] = useState<DocKind>(initialKind);
  const [prop, setProp] = useState<Property | null>(initialProp);
  const [custom, setCustom] = useState<boolean>(() => !!request && !initialProp);
  const [customTitle, setCustomTitle] = useState(request && !initialProp ? request.propertyTitle : "");
  const [search, setSearch] = useState("");
  const [deal, setDeal] = useState<Record<string, string>>(() => prefillDeal(initialKind, initialProp));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [owner, setOwner] = useState({ nume: "", telefon: "" });
  const [luniGarantie, setLuniGarantie] = useState(1);
  const [ultimaLuna, setUltimaLuna] = useState(false);

  const template = getTemplate(kind);
  const rental = kind === "contract_inchiriere";
  const plata = rental ? plataLaSemnare({ chirie: deal.chirie ?? "", luniGarantie, ultimaLuna }) : null;
  const options = useMemo(() => propertiesForKind(kind, properties).filter((p) => matches(search, p.title, p.neighborhood)).slice(0, 8), [kind, search]);

  const changeKind = (k: DocKind) => {
    const keep = prop && propertiesForKind(k, [prop]).length ? prop : null;
    const keys = new Set(getTemplate(k).dealKeys);
    const kept = Object.fromEntries(Object.entries(deal).filter(([key, v]) => v.trim() && v !== (rental ? RENTAL_DEFAULTS[key] : undefined) && keys.has(key) && key !== "pret" && key !== "chirie"));
    setKind(k);
    setFile(null); // the file input unmounts with the contract fieldset: never submit a file it no longer shows
    setProp(keep);
    setDeal({ ...(k === "contract_inchiriere" ? RENTAL_DEFAULTS : {}), ...kept, ...prefillDeal(k, keep) });
  };
  const choose = (p: Property | null) => {
    setProp(p);
    setCustom(false);
    setSearch("");
    setDeal((d) => ({ ...d, ...prefillDeal(kind, p) }));
  };

  const propertyTitle = custom ? customTitle.trim() : (prop?.title ?? "");

  const submitContract = async () => {
    if (!file) return setError("Alege fișierul PDF al contractului.");
    // Only what Vlad typed: the schema rejects an empty value.
    const typed = Object.fromEntries(Object.entries(owner).filter(([, v]) => v.trim()));
    const prefill = signerFieldsSchema(kind, "proprietar").partial().safeParse(typed);
    if (!prefill.success) return setError(`Corectează câmpul: ${OWNER_LABEL[String(prefill.error.issues[0]?.path[0])] ?? "proprietar"}.`);
    setBusy(true);
    setError(null);
    try {
      const bytes = await readFile(file);
      const check = await checkContractFile(bytes);
      if (!check.ok) return setError(check.message);
      const r = await createDocument({
        kind,
        propertySlug: custom ? undefined : prop?.slug,
        propertyTitle,
        deal: { fileSha256: check.sha256, fileSize: String(check.size) },
        prefill: { proprietar: prefill.data as Record<string, string> },
      });
      const done: Created = { kind, id: r.id, links: r.links, title: propertyTitle, ownerPhone: prefill.data.telefon as string | undefined };
      try {
        await uploadContractFile(r.id, bytes);
        setCreated(done);
      } catch (err) {
        fail(err); // a 401 still ends the session
        setCreated({ ...done, uploadFailed: true });
      }
    } catch (err) {
      setError(fail(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyTitle) return setError("Alege proprietatea sau scrie titlul ei.");
    if (kind === "contract_proprietar") return submitContract();
    if (!deal.adresa?.trim()) return setError("Completează adresa exactă.");
    if (rental && !plata) return setError("Scrie chiria lunară în euro, fără zecimale (de exemplu 800).");
    const values = Object.fromEntries(template.dealKeys.map((k) => [k, deal[k] ?? ""]));
    Object.assign(values, plata?.deal);
    const parsed = dealFieldsSchema(kind).safeParse(values);
    if (!parsed.success) {
      const bad = String(parsed.error.issues[0]?.path[0] ?? "");
      return setError(`Corectează câmpul: ${dealLabel(bad)}.`);
    }
    setBusy(true);
    setError(null);
    try {
      const r = await createDocument({
        kind,
        requestId: requestId ?? undefined,
        propertySlug: custom ? undefined : prop?.slug,
        propertyTitle,
        deal: parsed.data as Record<string, string>,
      });
      setCreated({ kind, id: r.id, links: r.links, title: propertyTitle, clientPhone: request?.phone });
    } catch (err) {
      setError(fail(err));
    } finally {
      setBusy(false);
    }
  };

  if (created?.uploadFailed) {
    return (
      <div className="space-y-6">
        <h1 className="display-md text-ink">Document creat</h1>
        <p className="text-bronze" role="alert">
          Documentul a fost creat, dar fișierul nu s-a încărcat. Încearcă din nou din pagina documentului.
        </p>
        <Link className={BUTTON} href={`/admin/document/?id=${encodeURIComponent(created.id)}`}>
          Deschide documentul
        </Link>
      </div>
    );
  }

  if (created) {
    return (
      <div className="space-y-6">
        <h1 className="display-md text-ink">Document creat</h1>
        <p className="text-ink-soft" role="status">
          Trimite fiecărei părți linkul ei. <strong>Linkurile se văd doar acum</strong>: dacă le pierzi, generezi altele din pagina documentului.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {created.links.map((l) => (
            <LinkCard key={l.role} kind={created.kind} role={l.role} token={l.token} expiresAt={l.expiresAt} phone={l.role === "client" ? created.clientPhone : l.role === "proprietar" ? created.ownerPhone : undefined} />
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link className={BUTTON} href={`/admin/document/?id=${encodeURIComponent(created.id)}`}>
            Deschide documentul
          </Link>
          <Link className={BUTTON_LINE} href="/admin/">
            Înapoi la panou
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <h1 className="display-md text-ink">Document nou</h1>
      {request && (
        <p className="text-ink-soft text-sm">
          Din cererea lui <strong>{request.name}</strong> ({request.phone}).{kind !== "contract_proprietar" && " Datele clientului se completează automat."}
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="text-ink-soft text-sm">Tipul documentului</legend>
        <div className="flex flex-wrap gap-3">
          {KINDS.map((k) => (
            <label key={k} className={`cursor-pointer border px-4 py-3 text-sm ${k === kind ? "border-ink bg-ink text-paper" : "border-line text-ink"}`}>
              <input type="radio" name="kind" className="sr-only" checked={k === kind} onChange={() => changeKind(k)} />
              {KIND_LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-ink-soft text-sm">Proprietatea</legend>
        {(prop || custom) && (
          <p className="text-ink flex flex-wrap items-center gap-3">
            <strong>{propertyTitle || "Altă proprietate"}</strong>
            {prop && <span className="text-muted text-sm">{formatPrice(prop.price)}</span>}
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => { setProp(null); setCustom(false); }}>
              Schimbă
            </button>
          </p>
        )}
        {custom && (
          <label className="text-ink-soft block text-sm">
            Titlul proprietății
            <input className={INPUT} value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} />
          </label>
        )}
        {!prop && !custom && (
          <>
            <label className="text-ink-soft block text-sm">
              Caută în portofoliu
              <input className={INPUT} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <ul className="divide-line border-line divide-y border">
              {options.map((p) => (
                <li key={p.slug}>
                  <button type="button" className="hover:bg-paper-deep/40 flex w-full justify-between gap-4 px-3 py-3 text-left text-sm" onClick={() => choose(p)}>
                    <span className="text-ink">{p.title}</span>
                    <span className="text-muted shrink-0">{formatPrice(p.price)}</span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="hover:bg-paper-deep/40 w-full px-3 py-3 text-left text-sm" onClick={() => setCustom(true)}>
                  Altă proprietate (scrii tu titlul)
                </button>
              </li>
            </ul>
          </>
        )}
      </fieldset>

      {kind === "contract_proprietar" ? (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <legend className="text-ink-soft mb-3 text-sm">Contractul (PDF, cel mult 5 MB; nu se mai poate schimba după creare)</legend>
          <div className="sm:col-span-2">
            <PdfPicker label="Fișierul contractului" fileName={file?.name} onPick={(f) => setFile(f ?? null)} />
          </div>
          {(["nume", "telefon"] as const).map((k) => (
            <label key={k} className="text-ink-soft text-sm">
              {OWNER_LABEL[k]} (opțional)
              <input className={INPUT} type={k === "telefon" ? "tel" : "text"} value={owner[k]} onChange={(e) => setOwner((o) => ({ ...o, [k]: e.target.value }))} />
            </label>
          ))}
        </fieldset>
      ) : (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <legend className="text-ink-soft mb-3 text-sm">
            {kind === "fisa_vizionare" ? "Adresa vizionării" : "Datele contractului"} ({rental ? "toate sunt obligatorii, în afară de nr. contract; " : "doar adresa e obligatorie; ce lași gol rămâne gol în document, iar "}datele nu se mai pot modifica după creare)
          </legend>
          {template.dealKeys.filter((k) => !(rental && RENTAL_COMPUTED.has(k))).map((k) => (
            <label key={k} className={`text-ink-soft text-sm ${WIDE.has(k) ? "sm:col-span-2" : ""}`}>
              {dealLabel(k)}
              {k === "observatii" ? (
                <textarea className={INPUT} rows={3} value={deal[k] ?? ""} onChange={(e) => setDeal((d) => ({ ...d, [k]: e.target.value }))} />
              ) : (
                <input
                  className={INPUT}
                  list={k === "sursaPlata" ? "sursa-plata" : undefined}
                  value={deal[k] ?? ""}
                  onChange={(e) => setDeal((d) => ({ ...d, [k]: e.target.value }))}
                />
              )}
            </label>
          ))}
          {rental && (
            <>
              <label className="text-ink-soft text-sm">
                Garanția
                <select className={INPUT} value={luniGarantie} onChange={(e) => setLuniGarantie(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1 lună de chirie" : `${n} luni de chirie`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-ink flex items-center gap-3 self-end py-3 text-sm">
                <input type="checkbox" className="size-5 shrink-0" checked={ultimaLuna} onChange={(e) => setUltimaLuna(e.target.checked)} />
                Ultima lună plătită în avans
              </label>
              <div className="border-line border p-4 text-sm sm:col-span-2" aria-live="polite">
                <p className="text-ink font-medium">
                  {plata ? `De plată la semnare: ${euro(plata.total)} euro` : "Scrie chiria lunară ca să apară totalul de la semnare."}
                </p>
                {plata && <p className="text-ink-soft mt-2">3.2 Chiriasul va achita la semnarea contractului {plata.deal.plataLaSemnare}</p>}
              </div>
            </>
          )}
          <datalist id="sursa-plata">
            {SURSA_PLATA.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </fieldset>
      )}

      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={BUTTON} disabled={busy}>
        {busy ? "Se creează…" : "Creează documentul"}
      </button>
    </form>
  );
}

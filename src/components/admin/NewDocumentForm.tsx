"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { createDocument, listRequests, uploadContractFile, type SignerLink } from "../../lib/api";
import { getTemplate, type DocKind } from "../../lib/documente";
import { euro, plataLaSemnare } from "../../lib/documente/chirie";
import { dealFieldsSchema, signerFieldsSchema } from "../../lib/documente/schema";
import { properties } from "../../lib/properties";
import { useAdmin } from "./AdminShell";
import { checkContractFile, readFile } from "./contractFile";
import { LinkCard } from "./LinkCard";
import { dealForKind, dealForProperty, dealLabel, KIND_LABEL, kindForRequest, prefillDeal, propertiesForKind } from "./state";
import { PdfPicker } from "./PdfPicker";
import { PropertyPicker, pickedTitle, type PickedProperty } from "./PropertyPicker";
import { BUTTON, BUTTON_LINE, INPUT, LEGEND } from "./ui";
import { useLoad } from "./useLoad";

const KINDS: DocKind[] = ["oferta_cumparare", "rezervare_vanzare", "rezervare_inchiriere", "contract_inchiriere", "contract_reprezentare", "fisa_vizionare", "contract_proprietar"];
const WIDE = new Set([
  "adresa", "observatii", "iban", "titularCont", "sursaPlata",
  "calitate", "adresaCorespondenta", "altiClienti", "persoaneReprezentate", "pretOferta", "alteDateCadastrale", "descriere", "vicii", "beneficiarReal", "modificari",
]);
const MULTILINE = new Set(["observatii", "descriere", "vicii", "modificari"]);
/** Suggestions per field; Vlad can still type anything. */
const SUGGESTIONS: Record<string, string[]> = {
  sursaPlata: ["surse proprii", "credit imobiliar", "parte din surse proprii, parte din credit imobiliar"],
  tipImobil: ["apartament", "teren", "teren + construcții", "construcții + drept de folosință teren"],
};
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
  const [picked, setPicked] = useState<PickedProperty>(() => ({
    prop: initialProp,
    custom: !!request && !initialProp,
    customTitle: request && !initialProp ? request.propertyTitle : "",
  }));
  const { prop, custom } = picked;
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
  const representation = kind === "contract_reprezentare";
  const offer = kind === "oferta_cumparare";
  const plata = rental ? plataLaSemnare({ chirie: deal.chirie ?? "", luniGarantie, ultimaLuna }) : null;

  const changeKind = (k: DocKind) => {
    const keep = prop && propertiesForKind(k, [prop]).length ? prop : null;
    setKind(k);
    setFile(null); // the file input unmounts with the contract fieldset: never submit a file it no longer shows
    setPicked((v) => ({ ...v, prop: keep }));
    if (prop && !keep) setOwner({ nume: "", telefon: "" }); // the property is dropped, and its owner with it
    setDeal(dealForKind(kind, k, deal, keep));
  };
  const pick = (v: PickedProperty) => {
    setPicked(v);
    // Leaving a property (or a free-text one) or picking another; typing the free-text title is neither.
    if (v.prop !== prop || (custom && !v.custom)) {
      const leaving = !!prop || custom;
      setDeal((d) => dealForProperty(kind, d, v.prop, leaving));
      if (leaving) setOwner({ nume: "", telefon: "" }); // another property, another owner
    }
  };

  const propertyTitle = pickedTitle(picked);

  /** The owner's name and phone, only what Vlad typed: the schema rejects an empty value. Null after showing what is wrong. */
  const ownerPrefill = (): Record<string, string> | null => {
    const typed = Object.fromEntries(Object.entries(owner).filter(([, v]) => v.trim()));
    const prefill = signerFieldsSchema(kind, "proprietar").partial().safeParse(typed);
    if (prefill.success) return prefill.data as Record<string, string>;
    setError(`Corectează câmpul: ${OWNER_LABEL[String(prefill.error.issues[0]?.path[0])] ?? "proprietar"}.`);
    return null;
  };

  const submitContract = async () => {
    if (!file) return setError("Alege fișierul PDF al contractului.");
    const proprietar = ownerPrefill();
    if (!proprietar) return;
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
        prefill: { proprietar },
      });
      const done: Created = { kind, id: r.id, links: r.links, title: propertyTitle, ownerPhone: proprietar.telefon };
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
    if (!offer && !deal.adresa?.trim()) return setError("Completează adresa exactă.");
    if (rental && !plata) return setError("Scrie chiria lunară în euro, fără zecimale (de exemplu 800).");
    const values = Object.fromEntries(template.dealKeys.map((k) => [k, deal[k] ?? ""]));
    Object.assign(values, plata?.deal);
    const parsed = dealFieldsSchema(kind).safeParse(values);
    if (!parsed.success) {
      const bad = String(parsed.error.issues[0]?.path[0] ?? "");
      return setError(`Corectează câmpul: ${dealLabel(bad)}.`);
    }
    const proprietar = representation ? ownerPrefill() : undefined;
    if (proprietar === null) return;
    setBusy(true);
    setError(null);
    try {
      const r = await createDocument({
        kind,
        // A request is the client's, who is no party to a representation contract.
        requestId: representation ? undefined : (requestId ?? undefined),
        propertySlug: custom ? undefined : prop?.slug,
        propertyTitle,
        deal: parsed.data as Record<string, string>,
        prefill: proprietar && { proprietar },
      });
      setCreated({ kind, id: r.id, links: r.links, title: propertyTitle, clientPhone: request?.phone, ownerPhone: proprietar?.telefon });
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

  const ownerFields = (["nume", "telefon"] as const).map((k) => (
    <label key={k} className="text-ink-soft text-sm">
      {OWNER_LABEL[k]} (opțional)
      <input className={INPUT} type={k === "telefon" ? "tel" : "text"} value={owner[k]} onChange={(e) => setOwner((o) => ({ ...o, [k]: e.target.value }))} />
    </label>
  ));

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-12">
      <h1 className="display-md text-ink">Document nou</h1>
      {request && (
        <p className="text-ink-soft text-sm">
          Din cererea lui <strong>{request.name}</strong> ({request.phone}).{kind !== "contract_proprietar" && !representation && (offer ? " Numele clientului se completează automat." : " Datele clientului se completează automat.")}
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className={LEGEND}>Tipul documentului</legend>
        <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">
          {KINDS.map((k) => (
            <label key={k} className={`flex cursor-pointer items-center border px-4 py-3 text-sm focus-within:outline-2 focus-within:outline-offset-2 ${k === kind ? "border-ink bg-ink text-paper" : "border-line text-ink"}`}>
              <input type="radio" name="kind" className="sr-only" checked={k === kind} onChange={() => changeKind(k)} />
              {KIND_LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <PropertyPicker list={propertiesForKind(kind, properties)} value={picked} onChange={pick} />

      {kind === "contract_proprietar" ? (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <legend className={LEGEND}>Contractul</legend>
          <p className="text-muted text-sm sm:col-span-2">PDF, cel mult 5 MB. Nu se mai poate schimba după creare.</p>
          <div className="sm:col-span-2">
            <PdfPicker label="Fișierul contractului" fileName={file?.name} onPick={(f) => setFile(f ?? null)} />
          </div>
          {ownerFields}
        </fieldset>
      ) : offer ? (
        <p className="text-muted text-sm">Cumpărătorul completează singur oferta: adresa, prețul, plata și termenul. Tu îi trimiți doar linkul.</p>
      ) : (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <legend className={LEGEND}>{kind === "fisa_vizionare" ? "Adresa vizionării" : "Datele contractului"}</legend>
          <p className="text-muted text-sm sm:col-span-2">
            {rental || representation ? "Toate sunt obligatorii, în afară de nr. contract." : "Doar adresa e obligatorie; ce lași gol rămâne gol în document."} Datele nu se mai pot modifica după creare.
          </p>
          {representation && (
            <p className="text-muted text-sm sm:col-span-2">
              Persoana trecută la „Împreună cu / pentru” nu semnează pe site. Dacă proprietarul locuiește chiar în imobil, contractul cere o altă adresă de corespondență.
            </p>
          )}
          {template.dealKeys.filter((k) => !(rental && RENTAL_COMPUTED.has(k))).map((k) => (
            <label key={k} className={`text-ink-soft text-sm ${WIDE.has(k) ? "sm:col-span-2" : ""}`}>
              {dealLabel(k)}
              {MULTILINE.has(k) ? (
                <textarea className={INPUT} rows={3} value={deal[k] ?? ""} onChange={(e) => setDeal((d) => ({ ...d, [k]: e.target.value }))} />
              ) : (
                <input
                  className={INPUT}
                  list={k in SUGGESTIONS ? `sugestii-${k}` : undefined}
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
          {Object.entries(SUGGESTIONS).map(([k, list]) => (
            <datalist key={k} id={`sugestii-${k}`}>
              {list.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          ))}
        </fieldset>
      )}

      {representation && (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <legend className={LEGEND}>Proprietarul</legend>
          <p className="text-muted text-sm sm:col-span-2">Își completează singur datele când semnează.</p>
          {ownerFields}
        </fieldset>
      )}

      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${BUTTON} w-full sm:w-auto`} disabled={busy}>
        {busy ? "Se creează…" : "Creează documentul"}
      </button>
    </form>
  );
}

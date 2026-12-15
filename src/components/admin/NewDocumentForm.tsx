"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { createDocument, listRequests, type SignerLink } from "../../lib/api";
import { getTemplate, type DocKind } from "../../lib/documente";
import { dealFieldsSchema } from "../../lib/documente/schema";
import { formatPrice, properties, type Property } from "../../lib/properties";
import { useAdmin } from "./AdminShell";
import { LinkCard } from "./LinkCard";
import { dealLabel, KIND_LABEL, kindForRequest, matches, prefillDeal, propertiesForKind } from "./state";
import { BUTTON, BUTTON_LINE, INPUT } from "./ui";
import { useLoad } from "./useLoad";

const KINDS: DocKind[] = ["rezervare_vanzare", "rezervare_inchiriere", "fisa_vizionare"];
const WIDE = new Set(["adresa", "observatii", "iban", "titularCont", "sursaPlata"]);
/** Suggestions for the payment source; Vlad can still type anything. */
const SURSA_PLATA = ["surse proprii", "credit imobiliar", "parte din surse proprii, parte din credit imobiliar"];

interface Created {
  kind: DocKind;
  id: string;
  links: SignerLink[];
  title: string;
  clientPhone?: string;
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

  const template = getTemplate(kind);
  const options = useMemo(() => propertiesForKind(kind, properties).filter((p) => matches(search, p.title, p.neighborhood)).slice(0, 8), [kind, search]);

  const changeKind = (k: DocKind) => {
    const keep = prop && propertiesForKind(k, [prop]).length ? prop : null;
    const keys = new Set(getTemplate(k).dealKeys);
    const kept = Object.fromEntries(Object.entries(deal).filter(([key]) => keys.has(key) && key !== "pret" && key !== "chirie"));
    setKind(k);
    setProp(keep);
    setDeal({ ...kept, ...prefillDeal(k, keep) });
  };
  const choose = (p: Property | null) => {
    setProp(p);
    setCustom(false);
    setSearch("");
    setDeal((d) => ({ ...d, ...prefillDeal(kind, p) }));
  };

  const propertyTitle = custom ? customTitle.trim() : (prop?.title ?? "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyTitle) return setError("Alege proprietatea sau scrie titlul ei.");
    if (!deal.adresa?.trim()) return setError("Completează adresa exactă.");
    const values = Object.fromEntries(template.dealKeys.map((k) => [k, deal[k] ?? ""]));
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

  if (created) {
    return (
      <div className="space-y-6">
        <h1 className="display-md text-ink">Document creat</h1>
        <p className="text-ink-soft" role="status">
          Trimite fiecărei părți linkul ei. <strong>Linkurile se văd doar acum</strong>: dacă le pierzi, generezi altele din pagina documentului.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {created.links.map((l) => (
            <LinkCard key={l.role} kind={created.kind} role={l.role} token={l.token} expiresAt={l.expiresAt} propertyTitle={created.title} phone={l.role === "client" ? created.clientPhone : undefined} />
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
          Din cererea lui <strong>{request.name}</strong> ({request.phone}). Datele clientului se completează automat.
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

      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <legend className="text-ink-soft mb-3 text-sm">
          {kind === "fisa_vizionare" ? "Adresa vizionării" : "Datele contractului"} (doar adresa e obligatorie; ce lași gol rămâne gol în document, iar datele nu se mai pot modifica după creare)
        </legend>
        {template.dealKeys.map((k) => (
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
        <datalist id="sursa-plata">
          {SURSA_PLATA.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </fieldset>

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

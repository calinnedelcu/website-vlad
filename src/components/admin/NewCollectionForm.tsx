"use client";

import Link from "next/link";
import { useState } from "react";
import { createCollection, type CollectionLink } from "../../lib/api";
import { DEFAULT_ITEMS, MAX_ITEMS, parseItems } from "../../lib/colectare";
import { isValidPhone } from "../../lib/documente/schema";
import { properties } from "../../lib/properties";
import { useAdmin } from "./AdminShell";
import { CollectionLinkCard } from "./CollectionLinkCard";
import { PropertyPicker, pickedTitle, type PickedProperty } from "./PropertyPicker";
import { propertiesForKind } from "./state";
import { BUTTON, BUTTON_LINE, INPUT, LEGEND } from "./ui";

const ACTIVE = propertiesForKind("fisa_vizionare", properties);
const listFor = (deal: keyof typeof DEFAULT_ITEMS) => DEFAULT_ITEMS[deal].join("\n");

export function NewCollectionForm() {
  const { fail } = useAdmin();
  const [picked, setPicked] = useState<PickedProperty>({ prop: null, custom: false, customTitle: "" });
  const [personName, setPersonName] = useState("");
  const [phone, setPhone] = useState("");
  const [deal, setDeal] = useState<keyof typeof DEFAULT_ITEMS>("vanzare");
  const [list, setList] = useState(() => listFor("vanzare"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CollectionLink | null>(null);

  const changeDeal = (d: keyof typeof DEFAULT_ITEMS) => {
    // A list Vlad edited stays as he wrote it.
    if (list === listFor(deal)) setList(listFor(d));
    setDeal(d);
  };
  const propertyTitle = pickedTitle(picked);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = parseItems(list);
    if (!propertyTitle) return setError("Alege proprietatea sau scrie titlul ei.");
    if (phone.trim() && !isValidPhone(phone)) return setError("Corectează telefonul.");
    if (!items.length) return setError("Scrie cel puțin un document în listă.");
    if (items.length > MAX_ITEMS) return setError(`Lista poate avea cel mult ${MAX_ITEMS} de documente.`);
    if (items.some((i) => i.length > 120)) return setError("Un document din listă are peste 120 de caractere.");
    setBusy(true);
    setError(null);
    try {
      setCreated(
        await createCollection({
          propertySlug: picked.custom ? undefined : picked.prop?.slug,
          propertyTitle,
          personName: personName.trim() || undefined,
          phone: phone.trim() || undefined,
          items,
        }),
      );
    } catch (err) {
      setError(fail(err));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="space-y-6">
        <h1 className="display-md text-ink">Link creat</h1>
        <p className="text-ink-soft" role="status">
          <strong>Linkul se vede doar acum</strong>: dacă îl pierzi, generezi altul din pagina cererii.
        </p>
        <CollectionLinkCard link={created} phone={phone} />
        <div className="flex flex-wrap gap-3">
          <Link className={BUTTON} href={`/admin/acte/?id=${encodeURIComponent(created.id)}`}>
            Deschide cererea
          </Link>
          <Link className={BUTTON_LINE} href="/admin/">
            Înapoi la panou
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-12">
      <h1 className="display-md text-ink">Cere documente</h1>
      <PropertyPicker
        list={ACTIVE}
        value={picked}
        onChange={(v) => {
          setPicked(v);
          if (v.prop && v.prop !== picked.prop) changeDeal(v.prop.deal);
        }}
      />
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <legend className={LEGEND}>Cine trimite documentele</legend>
        <p className="text-muted text-sm sm:col-span-2">Opțional.</p>
        <label className="text-ink-soft text-sm">
          Nume
          <input className={INPUT} maxLength={120} value={personName} onChange={(e) => setPersonName(e.target.value)} />
        </label>
        <label className="text-ink-soft text-sm">
          Telefon
          <input className={INPUT} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
      </fieldset>
      <fieldset disabled={busy} className="space-y-3">
        <legend className={LEGEND}>Lista de documente</legend>
        <div className="mt-4 flex flex-wrap gap-3">
          {(["vanzare", "inchiriere"] as const).map((d) => (
            <label key={d} className={`cursor-pointer border px-4 py-3 text-sm focus-within:outline-2 focus-within:outline-offset-2 ${d === deal ? "border-ink bg-ink text-paper" : "border-line text-ink"}`}>
              <input type="radio" name="deal" className="sr-only" checked={d === deal} onChange={() => changeDeal(d)} />
              {d === "vanzare" ? "Vânzare" : "Închiriere"}
            </label>
          ))}
        </div>
        <label className="text-ink-soft block text-sm">
          Câte unul pe rând; adaugi sau ștergi ce vrei
          <textarea className={INPUT} rows={10} value={list} onChange={(e) => setList(e.target.value)} />
        </label>
      </fieldset>
      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${BUTTON} w-full sm:w-auto`} disabled={busy}>
        {busy ? "Se creează…" : "Creează linkul"}
      </button>
    </form>
  );
}

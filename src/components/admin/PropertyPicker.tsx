"use client";

import { useState } from "react";
import { formatPrice, type Property } from "../../lib/properties";
import { matches } from "./state";
import { INPUT } from "./ui";

/** A portfolio property, or `custom` with a title Vlad types. */
export interface PickedProperty {
  prop: Property | null;
  custom: boolean;
  customTitle: string;
}
export const pickedTitle = (v: PickedProperty): string => (v.custom ? v.customTitle.trim() : (v.prop?.title ?? ""));

/** Search in `list` and pick one, or type the title of another property. */
export function PropertyPicker({ list, value, onChange }: { list: Property[]; value: PickedProperty; onChange: (v: PickedProperty) => void }) {
  const [search, setSearch] = useState("");
  const { prop, custom, customTitle } = value;
  const options = list.filter((p) => matches(search, p.title, p.neighborhood)).slice(0, 8);

  return (
    <fieldset className="space-y-3">
      <legend className="text-ink-soft text-sm">Proprietatea</legend>
      {(prop || custom) && (
        <p className="text-ink flex flex-wrap items-center gap-3">
          <strong>{pickedTitle(value) || "Altă proprietate"}</strong>
          {prop && <span className="text-muted text-sm">{formatPrice(prop.price)}</span>}
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => onChange({ ...value, prop: null, custom: false })}>
            Schimbă
          </button>
        </p>
      )}
      {custom && (
        <label className="text-ink-soft block text-sm">
          Titlul proprietății
          <input className={INPUT} value={customTitle} onChange={(e) => onChange({ ...value, customTitle: e.target.value })} />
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
                <button
                  type="button"
                  className="hover:bg-paper-deep/40 flex w-full justify-between gap-4 px-3 py-3 text-left text-sm"
                  onClick={() => {
                    setSearch("");
                    onChange({ ...value, prop: p, custom: false });
                  }}
                >
                  <span className="text-ink">{p.title}</span>
                  <span className="text-muted shrink-0">{formatPrice(p.price)}</span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="hover:bg-paper-deep/40 w-full px-3 py-3 text-left text-sm" onClick={() => onChange({ ...value, custom: true })}>
                Altă proprietate (scrii tu titlul)
              </button>
            </li>
          </ul>
        </>
      )}
    </fieldset>
  );
}

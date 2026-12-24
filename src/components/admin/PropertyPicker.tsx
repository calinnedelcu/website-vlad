"use client";

import { useState } from "react";
import { formatPrice, type Property } from "../../lib/properties";
import { PropertyPhoto } from "./PropertyPhoto";
import { matches } from "./state";
import { INPUT, LEGEND } from "./ui";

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
      <legend className={LEGEND}>Proprietatea</legend>
      {(prop || custom) && (
        <div className="text-ink mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <PropertyPhoto slug={prop?.slug} className="size-19" />
          <strong>{pickedTitle(value) || "Altă proprietate"}</strong>
          {prop && <span className="text-muted text-sm">{formatPrice(prop.price)}</span>}
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => onChange({ ...value, prop: null, custom: false })}>
            Schimbă
          </button>
        </div>
      )}
      {custom && (
        <label className="text-ink-soft block text-sm">
          Titlul proprietății
          <input className={INPUT} value={customTitle} onChange={(e) => onChange({ ...value, customTitle: e.target.value })} />
        </label>
      )}
      {!prop && !custom && (
        <>
          <label className="text-ink-soft mt-4 block text-sm">
            Caută în portofoliu
            <input className={INPUT} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <ul className="divide-line border-line divide-y border">
            {options.map((p) => (
              <li key={p.slug}>
                <button
                  type="button"
                  className="hover:bg-paper-deep/40 flex w-full items-center gap-4 px-3 py-2 text-left text-sm"
                  onClick={() => {
                    setSearch("");
                    onChange({ ...value, prop: p, custom: false });
                  }}
                >
                  <PropertyPhoto slug={p.slug} className="h-11 w-14" />
                  <span className="text-ink flex-1">{p.title}</span>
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

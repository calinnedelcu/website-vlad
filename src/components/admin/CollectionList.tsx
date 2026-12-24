import Link from "next/link";
import type { CollectionSummary } from "../../lib/colectare";
import { PropertyPhoto } from "./PropertyPhoto";
import { CELL, fmtDate, ROW } from "./ui";

const href = (c: CollectionSummary) => `/admin/acte/?id=${encodeURIComponent(c.id)}`;
const Received = ({ c }: { c: CollectionSummary }) => (
  <span className={`block text-sm ${c.received === c.items.length ? "text-ink" : "text-bronze"}`}>
    {c.received} din {c.items.length} acte primite
  </span>
);

/** Paper requests still missing something. */
export function OpenCollections({ rows }: { rows: CollectionSummary[] }) {
  return rows.map((c) => (
    <li key={c.id}>
      <Link href={href(c)} className="group flex gap-4 py-4">
        <PropertyPhoto className="size-19" />
        <span className="min-w-0 flex-1">
          <span className="text-ink block leading-snug underline-offset-4 group-hover:underline">{c.personName ? `Acte de la ${c.personName}` : "Acte cerute"}</span>
          <span className="text-muted block text-sm">{c.propertyTitle}</span>
          <Received c={c} />
        </span>
      </Link>
    </li>
  ));
}

export function CollectionList({ rows }: { rows: CollectionSummary[] }) {
  return rows.map((c) => (
    <li key={c.id}>
      <Link href={href(c)} className="group flex gap-4 py-3 md:items-center">
        <PropertyPhoto className="h-11 w-14" />
        <span className={ROW}>
          <span className="text-ink block underline-offset-4 group-hover:underline">{c.propertyTitle}</span>
          <span className={CELL}>{c.personName ?? "Fără nume"}</span>
          <span className={CELL}>Acte primite</span>
          <span className="text-muted text-sm">{fmtDate(c.createdAt)}</span>
          <Received c={c} />
        </span>
      </Link>
    </li>
  ));
}

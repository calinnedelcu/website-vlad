import Link from "next/link";
import type { CollectionSummary } from "../../lib/colectare";
import { BUTTON, fmtDate } from "./ui";

export function CollectionList({ rows }: { rows: CollectionSummary[] }) {
  return (
    <div>
      <Link className={`${BUTTON} inline-block`} href="/admin/acte/">
        Cere documente
      </Link>
      {!rows.length && <p className="text-muted py-8 text-sm">Nu există cereri de documente.</p>}
      <ul className="divide-line mt-4 divide-y">
        {rows.map((c) => (
          <li key={c.id}>
            <Link
              href={`/admin/acte/?id=${encodeURIComponent(c.id)}`}
              className="hover:bg-paper-deep/40 grid gap-2 px-1 py-4 md:grid-cols-[2fr_1.5fr_1fr_auto] md:items-center md:gap-6"
            >
              <span className="text-ink">{c.propertyTitle}</span>
              <span className="text-ink-soft text-sm">{c.personName ?? "Fără nume"}</span>
              <span className="text-muted text-sm">{fmtDate(c.createdAt)}</span>
              <span className={`justify-self-start border px-2 py-0.5 text-xs ${c.received === c.items.length ? "border-ink bg-ink text-paper" : "border-bronze text-bronze"}`}>
                {c.received} din {c.items.length} primite
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

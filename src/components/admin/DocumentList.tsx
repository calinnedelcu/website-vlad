"use client";

import Link from "next/link";
import type { DocSummary } from "../../lib/documente/api-types";
import { docBadges } from "./state";
import { fmtDate } from "./ui";

const TONE = { wait: "border-bronze text-bronze", done: "border-ink bg-ink text-paper", off: "border-line text-muted" } as const;

export function Badges({ doc }: { doc: Pick<DocSummary, "status" | "signers"> }) {
  return (
    <span className="flex flex-wrap gap-2">
      {docBadges(doc).map((b) => (
        <span key={b.label} className={`border px-2 py-0.5 text-xs ${TONE[b.tone]}`}>
          {b.label}
        </span>
      ))}
    </span>
  );
}

export function DocumentList({ docs }: { docs: DocSummary[] }) {
  if (!docs.length) return <p className="text-muted py-8 text-sm">Nu există documente.</p>;
  return (
    <ul className="divide-line divide-y">
      {docs.map((d) => (
        <li key={d.id}>
          <Link
            href={`/admin/document/?id=${encodeURIComponent(d.id)}`}
            className="hover:bg-paper-deep/40 grid gap-2 px-1 py-4 md:grid-cols-[2fr_1.5fr_1fr_auto] md:items-center md:gap-6"
          >
            <span className="text-ink">{d.propertyTitle}</span>
            <span className="text-ink-soft text-sm">{d.clientName ?? (d.kind === "contract_proprietar" || d.kind === "contract_reprezentare" ? "Proprietar necompletat încă" : "Client necompletat încă")}</span>
            <span className="text-muted text-sm">{fmtDate(d.createdAt)}</span>
            <Badges doc={d} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

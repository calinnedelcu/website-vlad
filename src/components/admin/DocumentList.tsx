"use client";

import Link from "next/link";
import type { DocSummary } from "../../lib/documente/api-types";
import { PropertyPhoto } from "./PropertyPhoto";
import { SignatureLines } from "./SignatureLines";
import { docBadges, KIND_LABEL } from "./state";
import { CELL, fmtDate, ROW } from "./ui";

const TONE = { wait: "text-bronze", done: "text-ink", off: "text-muted" } as const;
const href = (d: DocSummary) => `/admin/document/?id=${encodeURIComponent(d.id)}`;
const person = (d: DocSummary) =>
  d.clientName ?? (d.kind === "contract_proprietar" || d.kind === "contract_reprezentare" ? "Proprietar necompletat încă" : "Client necompletat încă");

export function Badges({ doc }: { doc: Pick<DocSummary, "status" | "signers"> }) {
  return (
    <span className="flex flex-wrap gap-x-3 text-sm">
      {docBadges(doc).map((b) => (
        <span key={b.label} className={TONE[b.tone]}>
          {b.label}
        </span>
      ))}
    </span>
  );
}

/** Open documents, with a line per signer. `sign`: only Vlad's signature is missing. */
export function OpenDocuments({ docs, sign = false }: { docs: DocSummary[]; sign?: boolean }) {
  return docs.map((d) => (
    <li key={d.id}>
      <Link href={href(d)} className="group flex gap-4 py-4">
        <PropertyPhoto slug={d.propertySlug} className="size-19" />
        <span className="min-w-0 flex-1">
          <span className="text-ink block leading-snug underline-offset-4 group-hover:underline">
            {!sign ? KIND_LABEL[d.kind] : d.kind === "contract_proprietar" ? "Semnează contractul cu proprietarul" : "Semnează contractul de reprezentare"}
          </span>
          <span className="text-muted block text-sm">
            {d.propertyTitle} · {person(d)}
          </span>
          <SignatureLines signers={d.signers} />
        </span>
      </Link>
    </li>
  ));
}

export function DocumentList({ docs }: { docs: DocSummary[] }) {
  return docs.map((d) => (
    <li key={d.id}>
      <Link href={href(d)} className="group flex gap-4 py-3 md:items-center">
        <PropertyPhoto slug={d.propertySlug} className="h-11 w-14" />
        <span className={ROW}>
          <span className="text-ink block underline-offset-4 group-hover:underline">{d.propertyTitle}</span>
          <span className={CELL}>{person(d)}</span>
          <span className={CELL}>{KIND_LABEL[d.kind]}</span>
          <span className="text-muted text-sm">{fmtDate(d.createdAt)}</span>
          <Badges doc={d} />
        </span>
      </Link>
    </li>
  ));
}

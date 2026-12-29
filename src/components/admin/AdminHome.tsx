"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { listCollections, listDocuments, listRequests } from "../../lib/api";
import { SEARCH_ID } from "./AdminHeader";
import { useAdmin } from "./AdminShell";
import { CollectionList, OpenCollections } from "./CollectionList";
import { DocumentList, OpenDocuments } from "./DocumentList";
import { RequestList } from "./RequestList";
import { board, filterDocs, filterRequests, inFilter, matches, type Filter } from "./state";
import { Tabs } from "./Tabs";
import { BOTTOM_BAR, BUTTON, BUTTON_LINE, INPUT } from "./ui";
import { useLoad } from "./useLoad";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "toate", label: "Toate" },
  { key: "cereri", label: "Cereri" },
  { key: "oferte", label: "Oferte" },
  { key: "rezervari", label: "Rezervări" },
  { key: "inchirieri", label: "Închirieri" },
  { key: "reprezentare", label: "Reprezentare" },
  { key: "proprietari", label: "Proprietari" },
  { key: "vizionari", label: "Vizionări" },
  { key: "acte", label: "Acte primite" },
];

function Section({ title, count, failed, empty, children }: { title: string; count: number | null; failed: boolean; empty: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="display-sm text-ink flex items-baseline justify-between pb-2">
        {title}
        {count !== null && <span className="nums text-bronze">{count}</span>}
      </h2>
      <ul className="border-line divide-line divide-y border-t">{children}</ul>
      {count === null ? (
        !failed && <p role="status" className="text-muted py-4 text-sm">
          Se încarcă…
        </p>
      ) : (
        !count && <p className="text-muted py-4 text-sm">{empty}</p>
      )}
    </section>
  );
}

export function AdminHome() {
  const { fail } = useAdmin();
  const [filter, setFilter] = useState<Filter>("toate");
  const [q, setQ] = useState("");
  const loadRequests = useCallback(() => listRequests(), []);
  const loadDocs = useCallback(() => listDocuments(), []);
  const loadCollections = useCallback(() => listCollections(), []);
  const requests = useLoad(loadRequests);
  const docs = useLoad(loadDocs);
  const collections = useLoad(loadCollections);

  const reqRows = requests.data ?? [];
  const docRows = docs.data ?? [];
  const paperRows = collections.data ?? [];
  const b = board(reqRows, docRows, paperRows);
  const error = requests.error ?? docs.error;
  const loaded = requests.data && docs.data;
  // The papers have their own error, so a Worker without them leaves the rest clean.
  const papersReady = collections.data || collections.error;
  const onRequestChange = () => {
    requests.reload();
    docs.reload();
  };

  const count = (f: Filter): number | undefined => {
    if (f === "cereri") return requests.data?.length;
    if (f === "acte") return collections.data?.length;
    if (f === "toate") return undefined;
    return docs.data?.filter((d) => inFilter(f, d.kind)).length;
  };
  // "Toate" lists requests only while searching: the new ones are above, the others mostly have a document.
  const shownRequests = filter === "cereri" || (filter === "toate" && q.trim()) ? filterRequests(reqRows, q) : [];
  const shownDocs = filterDocs(docRows.filter((d) => inFilter(filter, d.kind)), q);
  const shownPapers = filter === "acte" || filter === "toate" ? paperRows.filter((c) => matches(q, c.personName, c.propertyTitle)) : [];
  const nothing = loaded && papersReady && !shownRequests.length && !shownDocs.length && !shownPapers.length;

  return (
    <div className="space-y-12">
      <h1 className="sr-only">Administrare</h1>
      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        <Section title="De făcut" failed={!!error} count={loaded ? b.toSign.length + b.newRequests.length : null} empty="Nimic de făcut acum.">
          <OpenDocuments docs={b.toSign} sign />
          <RequestList rows={b.newRequests} onChange={onRequestChange} fail={fail} />
        </Section>
        <Section title="Aștepți răspuns" failed={!!error} count={docs.data && papersReady ? b.waitingDocs.length + b.waitingPapers.length : null} empty="Nu aștepți pe nimeni.">
          <OpenDocuments docs={b.waitingDocs} />
          <OpenCollections rows={b.waitingPapers} />
        </Section>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <h2 className="display-sm text-ink">Toate documentele</h2>
          <input
            id={SEARCH_ID}
            className={`${INPUT} md:max-w-sm`}
            type="search"
            aria-label="Caută după nume sau proprietate"
            placeholder="Caută după nume sau proprietate"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Tabs label="Filtrează documentele" tabs={FILTERS.map((f) => ({ ...f, count: count(f.key) }))} active={filter} onChange={setFilter} />
        {collections.error && (filter === "acte" || filter === "toate") && (
          <p className="text-bronze text-sm" role="alert">
            Actele primite: {collections.error}
          </p>
        )}
        <ul className="border-line divide-line divide-y border-t">
          <RequestList rows={shownRequests} onChange={onRequestChange} fail={fail} />
          <DocumentList docs={shownDocs} />
          <CollectionList rows={shownPapers} />
        </ul>
        {nothing && <p className="text-muted text-sm">{q.trim() ? "Nu am găsit nimic." : "Nu există nimic aici."}</p>}
      </section>

      <div className={`${BOTTOM_BAR} md:hidden`}>
        <Link className={BUTTON} href="/admin/nou/">
          Document nou
        </Link>
        <Link className={BUTTON_LINE} href="/admin/acte/">
          Cere acte
        </Link>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useState } from "react";
import { listCollections, listDocuments, listRequests } from "../../lib/api";
import type { DocKind } from "../../lib/documente";
import { useAdmin } from "./AdminShell";
import { CollectionList } from "./CollectionList";
import { DocumentList } from "./DocumentList";
import { ExportButton } from "./ExportButton";
import { RequestList } from "./RequestList";
import { filterDocs, filterRequests, matches } from "./state";
import { Tabs, type Tab } from "./Tabs";
import { INPUT } from "./ui";
import { useLoad } from "./useLoad";

type TabKey = "cereri" | "acte" | DocKind;
const TABS: { key: TabKey; label: string }[] = [
  { key: "cereri", label: "Cereri" },
  { key: "rezervare_vanzare", label: "Rezervări vânzare" },
  { key: "rezervare_inchiriere", label: "Rezervări închiriere" },
  { key: "contract_inchiriere", label: "Contracte închiriere" },
  { key: "fisa_vizionare", label: "Fișe vizionare" },
  { key: "contract_reprezentare", label: "Contracte reprezentare" },
  { key: "contract_proprietar", label: "Contracte proprietari" },
  { key: "acte", label: "Documente primite" },
];

export function AdminHome() {
  const { fail } = useAdmin();
  const [tab, setTab] = useState<TabKey>("cereri");
  const [q, setQ] = useState("");
  const loadRequests = useCallback(() => listRequests(), []);
  const loadDocs = useCallback(() => listDocuments(), []);
  const loadCollections = useCallback(() => listCollections(), []);
  const requests = useLoad(loadRequests);
  const docs = useLoad(loadDocs);
  const collections = useLoad(loadCollections);

  const tabs: Tab<TabKey>[] = TABS.map((t) => ({
    ...t,
    count: t.key === "cereri" ? requests.data?.length : t.key === "acte" ? collections.data?.length : docs.data?.filter((d) => d.kind === t.key).length,
  }));
  // The papers have their own error, so a Worker without them leaves the other tabs clean.
  const error = tab === "acte" ? collections.error : (requests.error ?? docs.error);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display-md text-ink">Administrare</h1>
        <ExportButton />
      </div>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <label className="text-ink-soft block max-w-md text-sm">
        Caută după nume client sau proprietate
        <input className={INPUT} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      {tab === "cereri" ? (
        requests.data ? (
          <RequestList rows={filterRequests(requests.data, q)} onChange={() => { requests.reload(); docs.reload(); }} fail={fail} />
        ) : (
          !error && <p role="status">Se încarcă…</p>
        )
      ) : tab === "acte" ? (
        collections.data ? (
          <CollectionList rows={collections.data.filter((c) => matches(q, c.personName, c.propertyTitle))} />
        ) : (
          !error && <p role="status">Se încarcă…</p>
        )
      ) : docs.data ? (
        <DocumentList docs={filterDocs(docs.data.filter((d) => d.kind === tab), q)} />
      ) : (
        !error && <p role="status">Se încarcă…</p>
      )}
    </div>
  );
}

import { ApiError } from "../../lib/api";
import type { Deal, Property } from "../../lib/properties";
import type { DocKind, SignerRole } from "../../lib/documente";
import type { DocStatus, DocSummary, RequestKind, RequestRow } from "../../lib/documente/api-types";

export const KIND_LABEL: Record<DocKind, string> = {
  fisa_vizionare: "Fișă de vizionare",
  rezervare_vanzare: "Rezervare vânzare",
  rezervare_inchiriere: "Rezervare închiriere",
  contract_inchiriere: "Contract închiriere",
  contract_proprietar: "Contract proprietar",
  contract_reprezentare: "Contract reprezentare",
};
export const ROLE_LABEL: Record<SignerRole, string> = { client: "Client", proprietar: "Proprietar", agentie: "Agenție" };
export const REQUEST_KIND_LABEL: Record<RequestKind, string> = { vizionare: "Vizionare", rezervare: "Rezervare" };
export const REQUEST_STATUS_LABEL = { nou: "Nou", preluat: "Preluat", respins: "Respins" } as const;

export const DEAL_LABEL: Record<string, string> = {
  nrContract: "Nr. contract",
  adresa: "Adresa exactă (strada, număr, apartament)",
  nrCF: "Nr. carte funciară",
  nrCadastru: "Nr. cadastral",
  dataPrezentarii: "Data prezentării",
  pret: "Preț (EUR)",
  pretLitere: "Preț, în litere",
  chirie: "Chirie lunară (EUR)",
  chirieLitere: "Chirie, în litere",
  garantie: "Garanție (EUR)",
  garantieLitere: "Garanție, în litere",
  durataLuni: "Durata (luni)",
  dataIncepere: "Data începerii",
  taxaRezervare: "Taxa de rezervare (EUR)",
  taxaRezervareLitere: "Taxa de rezervare, în litere",
  restPlata: "Rest de plată (EUR)",
  restPlataLitere: "Rest de plată, în litere",
  sursaPlata: "Sursa plății (restul de plată)",
  sumaLaSemnare: "Suma la semnare (EUR)",
  sumaLaSemnareLitere: "Suma la semnare, în litere",
  rezervareDela: "Rezervare de la data",
  rezervarePanaLa: "Rezervare până la data",
  termenSemnare: "Termen semnare contract",
  termenDemersuri: "Termen demersuri",
  iban: "IBAN",
  banca: "Banca",
  titularCont: "Titularul contului",
  despagubire: "Despăgubire (EUR)",
  despagubireLitere: "Despăgubire, în litere",
  dataPrelungire: "Data prelungirii",
  observatii: "Observații",
  dataContract: "Data contractului",
  dataSfarsit: "Data la care se termină",
  dataPredare: "Data preluării de către chiriaș",
  ziuaPlatii: "Ziua din lună până la care se plătește chiria",
  plataLaSemnare: "Plata la semnare (clauza 3.2)",
  persoaneMax: "Numărul maxim de persoane",
  fileSha256: "Amprenta SHA-256 a fișierului",
  fileSize: "Dimensiunea fișierului (octeți)",
};
export const dealLabel = (key: string): string => DEAL_LABEL[key] ?? key;

/** Lowercase, no diacritics, for tolerant search. */
const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** True when the (trimmed) query is empty or occurs in any of the values. */
export function matches(query: string, ...values: (string | null | undefined)[]): boolean {
  const q = fold(query.trim());
  return !q || values.some((v) => v != null && fold(v).includes(q));
}

export const filterDocs = (docs: DocSummary[], q: string): DocSummary[] =>
  docs.filter((d) => matches(q, d.clientName, d.propertyTitle));
export const filterRequests = (rows: RequestRow[], q: string): RequestRow[] =>
  rows.filter((r) => matches(q, r.name, r.propertyTitle));

export interface Badge {
  label: string;
  tone: "wait" | "done" | "off";
}
const WAITING: Record<SignerRole, string> = { client: "Așteaptă clientul", proprietar: "Așteaptă proprietarul", agentie: "Așteaptă agenția" };

/** One badge per missing signature while open; a single "Semnat" / "Anulat" otherwise. */
export function docBadges(d: Pick<DocSummary, "status" | "signers">): Badge[] {
  const status: DocStatus = d.status;
  if (status === "semnat") return [{ label: "Semnat", tone: "done" }];
  if (status === "anulat") return [{ label: "Anulat", tone: "off" }];
  return d.signers.filter((s) => s.state === "unused").map((s) => ({ label: WAITING[s.role], tone: "wait" as const }));
}

export type PickerProperty = Pick<Property, "slug" | "title" | "deal" | "price" | "status">;

/** Only active properties (available or reserved, as in the public portfolio); sales for a sale reservation, rentals for a rental, all otherwise. */
export function propertiesForKind<T extends Pick<Property, "deal" | "status">>(kind: DocKind, list: T[]): T[] {
  const active = list.filter((p) => p.status === "disponibil" || p.status === "rezervat");
  if (kind === "fisa_vizionare" || kind === "contract_proprietar") return active;
  const deal: Deal = kind === "rezervare_vanzare" ? "vanzare" : "inchiriere";
  return active.filter((p) => p.deal === deal);
}

/** Price (sale) or rent (rental) from the portfolio; nothing for a viewing sheet, a contract, a free-text property or "preț la cerere". */
export function prefillDeal(kind: DocKind, p: PickerProperty | null): Record<string, string> {
  if (!p || p.price.onRequest || kind === "fisa_vizionare" || kind === "contract_proprietar") return {};
  const amount = new Intl.NumberFormat("ro-RO", { useGrouping: "min2" }).format(p.price.amount);
  return { [kind === "rezervare_vanzare" ? "pret" : "chirie"]: amount };
}

export function kindForRequest(kind: RequestKind, deal: Deal | undefined): DocKind {
  if (kind === "vizionare") return "fisa_vizionare";
  return deal === "inchiriere" ? "rezervare_inchiriere" : "rezervare_vanzare";
}

/** `.catch` handler for deletes: a record that is already gone counts as deleted, so a retry can finish the job. */
export const ignoreMissing = (e: unknown): void => {
  if (!(e instanceof ApiError && e.status === 404)) throw e;
};

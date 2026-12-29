import { ApiError } from "../../lib/api";
import type { Deal, Property, PropertyKind } from "../../lib/properties";
import { getTemplate, type DocKind, type SignerRole } from "../../lib/documente";
import type { CollectionSummary } from "../../lib/colectare";
import type { DocStatus, DocSummary, RequestKind, RequestRow } from "../../lib/documente/api-types";

export const KIND_LABEL: Record<DocKind, string> = {
  fisa_vizionare: "Fișă de vizionare",
  rezervare_vanzare: "Rezervare vânzare",
  rezervare_inchiriere: "Rezervare închiriere",
  contract_inchiriere: "Contract închiriere",
  contract_proprietar: "Contract proprietar",
  contract_reprezentare: "Contract reprezentare",
  oferta_cumparare: "Ofertă de cumpărare",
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
  calitate: "Calitatea proprietarului (proprietar, coproprietar cu cota deținută, mandatar etc.)",
  adresaCorespondenta: "Adresa de corespondență",
  altiClienti: "Împreună cu / pentru (numele, domiciliul, CNP-ul, telefonul și emailul celei de-a doua persoane)",
  persoaneReprezentate: "Alte persoane reprezentate",
  tipContract: "Tipul contractului (vânzare, închiriere etc.)",
  pretOferta: "Prețul ofertei, cu moneda și modalitatea de plată",
  tipImobil: "Tipul imobilului",
  alteDateCadastrale: "Alte date cadastrale",
  descriere: "Descrierea completă a imobilului",
  vicii: "Vicii și sarcini cunoscute",
  comisionFix: "Comision fix la tranzacție gratuită sau preț derizoriu (EUR)",
  contBancar: "Contul bancar al agenției",
  dataInformarii: "Data la care proprietarul a primit informările",
  oraInformarii: "Ora la care le-a primit",
  beneficiarReal: "Beneficiarul real (de obicei proprietarul; scrie numele)",
  modificari: "Anexa 1: modificări negociate",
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

/** What waits for Vlad and what waits for others, from the lists alone. */
export function board(requests: RequestRow[], docs: DocSummary[], papers: CollectionSummary[]) {
  const open = docs.filter((d) => d.status === "trimis" || d.status === "partial");
  const mine = (d: DocSummary) => {
    const missing = d.signers.filter((s) => s.state === "unused");
    return missing.length > 0 && missing.every((s) => s.role === "agentie");
  };
  return {
    toSign: open.filter(mine),
    newRequests: requests.filter((r) => r.status === "nou"),
    waitingDocs: open.filter((d) => !mine(d)),
    waitingPapers: papers.filter((c) => c.received < c.items.length),
  };
}

const KIND_FILTER = {
  rezervare_vanzare: "rezervari",
  rezervare_inchiriere: "rezervari",
  contract_inchiriere: "inchirieri",
  contract_reprezentare: "reprezentare",
  oferta_cumparare: "oferte",
  contract_proprietar: "proprietari",
  fisa_vizionare: "vizionari",
} as const satisfies Record<DocKind, string>;
export type Filter = "toate" | "cereri" | "acte" | (typeof KIND_FILTER)[DocKind];
export const inFilter = (f: Filter, kind: DocKind): boolean => f === "toate" || KIND_FILTER[kind] === f;

export type PickerProperty = Pick<Property, "slug" | "title" | "kind" | "deal" | "price" | "status" | "specs">;

/** Only active properties (available or reserved, as in the public portfolio); sales for a sale reservation or an offer, rentals for a rental, all otherwise. */
export function propertiesForKind<T extends Pick<Property, "deal" | "status">>(kind: DocKind, list: T[]): T[] {
  const active = list.filter((p) => p.status === "disponibil" || p.status === "rezervat");
  if (kind === "fisa_vizionare" || kind === "contract_proprietar" || kind === "contract_reprezentare") return active;
  const deal: Deal = kind === "rezervare_vanzare" || kind === "oferta_cumparare" ? "vanzare" : "inchiriere";
  return active.filter((p) => p.deal === deal);
}

/** The property type as the representation contract words it. */
const PROPERTY_TYPE: Record<PropertyKind, string> = {
  apartament: "apartament",
  penthouse: "apartament",
  casa: "teren + construcții",
  vila: "teren + construcții",
  hala: "teren + construcții",
  teren: "teren",
  birouri: "birouri",
  "spatiu comercial": "spațiu comercial",
};
const number = new Intl.NumberFormat("ro-RO", { useGrouping: "min2" });

/** One line per known spec; a surface of 0 means unknown. */
function describeSpecs(s: Property["specs"]): string {
  return [
    s.surface && `Suprafață: ${number.format(s.surface)} mp`,
    s.land && `Teren: ${number.format(s.land)} mp`,
    s.rooms && `Camere: ${s.rooms}`,
    s.baths && `Băi: ${s.baths}`,
    s.floor && `Etaj: ${s.floor}`,
    s.year && `An construcție: ${s.year}`,
    s.parking && `Locuri de parcare: ${s.parking}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** What the portfolio fills in: price or rent for a reservation or rental, four fields for a representation contract, nothing for the other kinds or a free-text property. */
export function prefillDeal(kind: DocKind, p: PickerProperty | null): Record<string, string> {
  if (!p || kind === "fisa_vizionare" || kind === "contract_proprietar" || kind === "oferta_cumparare") return {};
  const amount = p.price.onRequest ? null : number.format(p.price.amount);
  if (kind === "contract_reprezentare") {
    const rent = p.deal === "inchiriere";
    const descriere = describeSpecs(p.specs);
    return {
      tipContract: rent ? "închiriere" : "vânzare",
      ...(amount && { pretOferta: `${amount} Euro${rent ? " pe lună" : ""}` }),
      tipImobil: PROPERTY_TYPE[p.kind],
      ...(descriere && { descriere }),
    };
  }
  return amount ? { [kind === "rezervare_vanzare" ? "pret" : "chirie"]: amount } : {};
}

const NA = "nu este cazul";
/** What a new contract starts with; Vlad can change each. The rental's come from the agency's Word contract. */
const DEAL_DEFAULTS: Partial<Record<DocKind, Record<string, string>>> = {
  contract_inchiriere: { durataLuni: "12", ziuaPlatii: "15", persoaneMax: "2" },
  contract_reprezentare: {
    calitate: "proprietar",
    adresaCorespondenta: "aceeași cu adresa de domiciliu",
    altiClienti: NA,
    persoaneReprezentate: NA,
    alteDateCadastrale: NA,
    contBancar: "cel indicat pe factură",
    modificari: NA,
  },
};

/** Under the other kinds these survive a change of property, so a representation contract does not take them over. */
const NOT_TAKEN_OVER = ["adresa", "nrCF", "nrCadastru"];

/** The form's values after the kind changes: what Vlad typed and the new kind also has, over its defaults; price and rent come only from the property. */
export function dealForKind(from: DocKind, to: DocKind, deal: Record<string, string>, p: PickerProperty | null): Record<string, string> {
  const keys = getTemplate(to).dealKeys;
  const kept = Object.entries(deal).filter(
    ([k, v]) => v.trim() && v !== DEAL_DEFAULTS[from]?.[k] && keys.includes(k) && k !== "pret" && k !== "chirie" &&
      !(to === "contract_reprezentare" && NOT_TAKEN_OVER.includes(k)),
  );
  return { ...DEAL_DEFAULTS[to], ...Object.fromEntries(kept), ...prefillDeal(to, p) };
}

/** All that stays in a representation contract when the property changes; the rest is about the old property or its owner. */
const KEPT_FIELDS = ["nrContract", "dataContract", "contBancar"];

/** The form's values after another property is picked (null = none or free text). `leaving`: another property was chosen before. */
export function dealForProperty(kind: DocKind, deal: Record<string, string>, p: PickerProperty | null, leaving: boolean): Record<string, string> {
  const kept =
    kind === "contract_reprezentare" && leaving
      ? { ...DEAL_DEFAULTS[kind], ...Object.fromEntries(Object.entries(deal).filter(([k]) => KEPT_FIELDS.includes(k))) }
      : deal;
  return { ...kept, ...prefillDeal(kind, p) };
}

export function kindForRequest(kind: RequestKind, deal: Deal | undefined): DocKind {
  if (kind === "vizionare") return "fisa_vizionare";
  return deal === "inchiriere" ? "rezervare_inchiriere" : "rezervare_vanzare";
}

/** `.catch` handler for deletes: a record that is already gone counts as deleted, so a retry can finish the job. */
export const ignoreMissing = (e: unknown): void => {
  if (!(e instanceof ApiError && e.status === 404)) throw e;
};

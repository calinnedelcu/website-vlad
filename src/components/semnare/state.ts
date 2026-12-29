import { ApiError, type SignInfo } from "../../lib/api";
import { VERSION_MESSAGE } from "../../lib/pdf/input";
import { MAX_PNG_BYTES, MIN_POINTS, pngBytes, signatureOk } from "./signature";

/** A link that cannot be used any more; each has its own page. */
export type Terminal = "invalid" | "expired" | "cancelled" | "signed";

export interface Described {
  message: string;
  terminal?: Terminal;
}

const GENERIC = "A apărut o eroare. Încearcă din nou.";

export function describeError(e: unknown): Described {
  if (!(e instanceof ApiError)) return { message: GENERIC };
  switch (e.code) {
    case "link_invalid":
      return { message: "Linkul nu e valid. Cere-i lui Vlad unul nou.", terminal: "invalid" };
    case "link_expirat":
      return { message: "Linkul a expirat. Cere-i lui Vlad unul nou.", terminal: "expired" };
    case "document_anulat":
      return { message: "Documentul a fost anulat. Dacă nu te așteptai la asta, scrie-i lui Vlad.", terminal: "cancelled" };
    case "deja_semnat":
      return { message: "Ai semnat deja acest document.", terminal: "signed" };
    case "versiune":
      return { message: VERSION_MESSAGE, terminal: "invalid" };
    case "text_diferit":
      return { message: "Textul documentului s-a schimbat. Reîncarcă pagina și verifică din nou." };
    case "semnatura_goala":
      return { message: "Semnătura e prea scurtă. Semnează în câmpul de mai sus." };
    case "semnatura_prea_mare":
      return { message: "Imaginea semnăturii e prea mare. Șterge și semnează din nou, mai mic." };
    case "fisier_lipsa":
      return { message: "Contractul nu a fost încă încărcat. Încearcă mai târziu." };
    case "incomplet":
      return { message: "Documentul nu e încă semnat de ambele părți." };
    case "retea":
    case "indisponibil":
      return { message: e.mesaj };
    default:
      return { message: GENERIC };
  }
}

/** Which screen `GET /sign/:token` leads to. */
export function stateOfInfo(i: Pick<SignInfo, "signed" | "complete">): "form" | "waiting" | "complete" {
  if (!i.signed) return "form";
  return i.complete ? "complete" : "waiting";
}

/** Network failure or 5xx: the server may or may not have stored the signature. */
export const isTransient = (e: unknown): boolean => e instanceof ApiError && (e.status === 0 || e.status >= 500);

export type SubmitOutcome =
  | { kind: "success" }
  | { kind: "terminal"; terminal: Terminal; message: string }
  | { kind: "message"; message: string };

/**
 * What a failed POST means. `deja_semnat` is a success only when an earlier attempt of ours failed
 * transiently (then the signature was stored). On a first attempt it means someone else signed
 * (another tab): our data was NOT stored, so it is the terminal "Deja semnat" state.
 */
export function submitOutcome(e: unknown, earlierTransient: boolean): SubmitOutcome {
  if (e instanceof ApiError && e.code === "deja_semnat" && earlierTransient) return { kind: "success" };
  const d = describeError(e);
  return d.terminal ? { kind: "terminal", terminal: d.terminal, message: d.message } : { kind: "message", message: d.message };
}

const FIELD_MESSAGE: Record<string, string> = {
  nume: "Scrie numele complet (minim 3 caractere).",
  dataNasterii: "Data nașterii trebuie să fie reală, cu vârsta între 18 și 110 ani.",
  cnp: "CNP invalid. Verifică cele 13 cifre.",
  actIdentitate: "Scrie seria și numărul actului de identitate (ex. RX 123456).",
  cetatenie: "Completează cetățenia.",
  domiciliu: "Completează domiciliul.",
  telefon: "Telefon invalid (de exemplu 0712 345 678; din străinătate, cu prefixul țării, ex. +49 30 1234567).",
  email: "Email invalid (de exemplu nume@exemplu.ro).",
  sursa: "Sursa e prea lungă (maxim 300 de caractere).",
  acordDate: "Alege da sau nu.",
  acordPromovare: "Alege da sau nu.",
  adresa: "Scrie adresa proprietății (maxim 300 de caractere).",
  pret: "Scrie prețul în euro, fără zecimale (de exemplu 120.000).",
  moneda: "Alege moneda.",
  modalitatePlata: "Scrie cum plătești (maxim 1000 de caractere).",
  zileContract: "Scrie un număr de zile între 1 și 365.",
  dataOferta: "Data telefonului nu este corectă. Verific-o și reîncarcă pagina.",
  imprumut: "Textul e prea lung (maxim 1000 de caractere).",
  bunuri: "Textul e prea lung (maxim 1000 de caractere).",
  mentiuni: "Textul e prea lung (maxim 1000 de caractere).",
  argumentare: "Textul e prea lung (maxim 1000 de caractere).",
};

/** First zod issue per field, as a short Romanian message. */
export function fieldErrors(issues: readonly { path: readonly PropertyKey[] }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "");
    if (k && !(k in out)) out[k] = FIELD_MESSAGE[k] ?? "Valoare invalidă.";
  }
  return out;
}

/** Why a drawn signature is not accepted; null when fine or when nothing is drawn yet. */
export function signatureProblem(points: number, png: string | null): string | null {
  if (png === null) return null;
  if (points < MIN_POINTS) return "Semnătura e prea scurtă. Șterge și desenează una mai lungă.";
  if (pngBytes(png) > MAX_PNG_BYTES) return "Imaginea semnăturii e prea mare. Șterge și semnează din nou, mai mic.";
  return null;
}

/** Flag for "an earlier POST failed transiently" after another failed attempt: only a transient error keeps it. */
export const nextTransient = (_prev: boolean, e: unknown): boolean => isTransient(e);

/** One line next to the disabled button: the first thing still missing, null when ready. */
export function submitHint(s: {
  invalidField: string | null;
  consent: boolean;
  points: number;
  png: string | null;
  /** Only for the owner's contract: whether "Am citit contractul" is ticked. */
  readContract?: boolean;
}): string | null {
  if (s.readContract === false) return "Bifează „Am citit contractul”.";
  if (s.invalidField) return `Corectează câmpul: ${s.invalidField}.`;
  if (!s.consent) return "Bifează acordul de mai sus.";
  if (signatureProblem(s.points, s.png)) return signatureProblem(s.points, s.png);
  if (!signatureOk(s.points, s.png)) return "Semnează în câmpul de mai sus.";
  return null;
}

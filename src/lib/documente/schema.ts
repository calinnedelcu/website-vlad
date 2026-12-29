import { z } from "zod";
import { euro, parseEuro } from "./chirie";
import { getTemplate, signerKeysFor } from "./index";
import { normalizeText } from "./text";
import { ACORD, MONEDE, type DocKind, type SignerRole } from "./types";

/** A Romanian mobile (071-079) or landline (02x, 03x), or a foreign number with its country code. Spaces, dots, dashes and "(0)" are allowed. */
export function isValidPhone(input: string): boolean {
  const d = input.replace(/\(0\)/g, "").replace(/[\s.\-()]/g, "");
  const intl = /^(?:\+|00)(\d+)$/.exec(d);
  const ro = intl ? (intl[1].startsWith("40") ? `0${intl[1].slice(2)}` : null) : d;
  if (ro !== null) return /^0(?:7[1-9]|[23][1-9])\d{7}$/.test(ro);
  return /^[1-9]\d{6,14}$/.test(intl![1]);
}
const CNP_WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];

/** Romanian CNP: 13 digits, first 1-9, a real month and day, and the official check digit. */
export function isValidCnp(s: string): boolean {
  if (!/^[1-9]\d{12}$/.test(s)) return false;
  const month = Number(s.slice(3, 5));
  const day = Number(s.slice(5, 7));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const sum = CNP_WEIGHTS.reduce((acc, w, i) => acc + w * Number(s[i]), 0) % 11;
  return (sum === 10 ? 1 : sum) === Number(s[12]);
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IBAN = /^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/;

/** String normalized (NFC, comma-below, trimmed) before the length checks. */
const text = (min: number, max: number) =>
  z.string().transform(normalizeText).pipe(z.string().min(min).max(max));

const short = text(1, 300);
const phone = z.string().transform(normalizeText).pipe(z.string().max(40).refine(isValidPhone));
const email = z.string().transform(normalizeText).pipe(z.string().max(300).regex(EMAIL));

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Zod runs every check even after a failed one, so this must not throw on bad input. */
function isRealDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && ymd(d) === s;
}

/** Real YYYY-MM-DD date, age between 18 and 110 today (UTC). */
const birthDate = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((s) => isRealDate(s))
      .refine((s) => {
        const now = new Date();
        const at = (years: number) =>
          ymd(new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate())));
        return isRealDate(s) && s <= at(18) && s > at(111);
      }),
  );

const cnp = z
  .string()
  .transform((s) => normalizeText(s).replace(/\s+/g, ""))
  .pipe(z.string().refine(isValidCnp));

/** ID card or passport series and number, e.g. "RX 123456"; upper-cased, spaces collapsed. */
const actIdentitate = z
  .string()
  .transform((s) => normalizeText(s).toUpperCase().replace(/\s+/g, " "))
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9 -]{3,18}[A-Z0-9]$/));

const iban = z
  .string()
  .transform((s) => normalizeText(s).replace(/\s+/g, ""))
  .pipe(z.union([z.literal(""), z.string().regex(IBAN)]));

/** Whole euros up to 99.999.999, printed with dots ("120.000"). */
const pretOferta = z
  .string()
  .transform(normalizeText)
  .pipe(z.string().regex(/^(\d{1,8}|\d{1,3}(?:\.\d{3}){1,2}|\d{1,3}(?: \d{3}){1,2})$/).refine((s) => /[1-9]/.test(s)))
  .transform((s) => euro(Number(s.replace(/[. ]/g, ""))));

/** `29.12.2026`, the date in Bucharest. */
export function dataAzi(now = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" }).format(now).split("-");
  return p.reverse().join(".");
}

/** Within a day of today: the page may stay open past midnight. */
const dataOferta = z.string().refine((s) => [-1, 0, 1].some((d) => dataAzi(new Date(Date.now() + d * 86400_000)) === s));

const long = text(1, 1000);
/** Left empty, it is printed as not applicable, so a signed offer has no blank. */
const optional = text(0, 1000).transform((s) => s || "nu este cazul");
/** Fields the page marks as optional. */
export const OPTIONAL_KEYS: ReadonlySet<string> = new Set(["sursa", "imprumut", "bunuri", "mentiuni", "argumentare"]);

const signerShape = {
  nume: text(3, 120),
  dataNasterii: birthDate,
  cnp,
  actIdentitate,
  cetatenie: short,
  domiciliu: short,
  telefon: phone,
  email,
  sursa: short,
  acordDate: z.enum(ACORD),
  acordPromovare: z.enum(ACORD),
  adresa: short,
  pret: pretOferta,
  moneda: z.enum(MONEDE),
  modalitatePlata: long,
  imprumut: optional,
  zileContract: text(1, 3).refine((s) => /^[1-9]\d*$/.test(s) && Number(s) <= 365),
  dataOferta,
  bunuri: optional,
  mentiuni: optional,
  argumentare: optional,
};

/** Exactly the template's `signerKeys`, or the role's own keys when `role` is given (all required except `sursa`); unknown keys rejected. */
export function signerFieldsSchema(kind: DocKind, role?: SignerRole) {
  const shape: Record<string, z.ZodType> = {};
  const t = getTemplate(kind);
  for (const key of role ? signerKeysFor(t, role) : t.signerKeys) {
    shape[key] = key === "sursa" ? signerShape.sursa.optional() : signerShape[key];
  }
  return z.object(shape).strict();
}

export const MAX_CONTRACT_BYTES = 5 * 1024 * 1024;

const contractDealShape = {
  fileSha256: z.string().regex(/^[0-9a-f]{64}$/),
  fileSize: z
    .string()
    .regex(/^[1-9]\d{0,7}$/)
    .refine((s) => Number(s) <= MAX_CONTRACT_BYTES),
};

const upTo = (max: number) => text(1, 3).refine((s) => /^[1-9]\d*$/.test(s) && Number(s) <= max);
/** The contract's text already carries the unit ("luni", "Euro", "persoane"), so these are bare numbers. */
const rentalShape: Record<string, z.ZodType> = {
  chirie: text(1, 20).refine((s) => parseEuro(s) !== null),
  durataLuni: upTo(120),
  ziuaPlatii: upTo(31),
  persoaneMax: upTo(50),
  plataLaSemnare: text(1, 1000),
};
/** The long fields stay well under the Worker's 32 KB body limit together. */
const representationShape: Record<string, z.ZodType> = {
  descriere: text(1, 2000),
  vicii: text(1, 1000),
  modificari: text(1, 3000),
  comisionFix: text(1, 20).refine((s) => parseEuro(s) !== null),
};
/** Kinds where every field but the contract number is required, with the fields that are not plain text up to 300 chars. */
const requiredShapes: Partial<Record<DocKind, Record<string, z.ZodType>>> = {
  contract_inchiriere: rentalShape,
  contract_reprezentare: representationShape,
};

/** Exactly the template's `dealKeys`, each optional text up to 300 chars; unknown keys rejected. The owner contract's two keys are required, and so is
 * everything in the rental and representation contracts except the number; a few of their fields may be longer. */
export function dealFieldsSchema(kind: DocKind) {
  const shape: Record<string, z.ZodType> = {};
  const required = requiredShapes[kind];
  for (const key of getTemplate(kind).dealKeys) {
    if (required && key !== "nrContract") {
      shape[key] = required[key] ?? text(1, 300);
      continue;
    }
    shape[key] = key in contractDealShape ? contractDealShape[key as keyof typeof contractDealShape] : (key === "iban" ? iban : text(0, 300)).optional();
  }
  return z.object(shape).strict();
}

export const requestInputSchema = z.object({
  kind: z.enum(["vizionare", "rezervare"]),
  propertySlug: text(1, 120),
  propertyTitle: text(1, 300),
  nume: text(3, 120),
  telefon: phone,
  email,
  mesaj: text(0, 1000).optional(),
  consent: z.literal(true),
  turnstileToken: z.string().min(1).max(4096),
  website: z.literal(""), // honeypot
});

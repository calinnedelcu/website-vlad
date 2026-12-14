import { z } from "zod";
import { getTemplate } from "./index";
import { normalizeText } from "./text";
import type { DocKind } from "./types";

const PHONE = /^\+?[0-9 ]{9,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IBAN = /^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/;

/** String normalized (NFC, comma-below, trimmed) before the length checks. */
const text = (min: number, max: number) =>
  z.string().transform(normalizeText).pipe(z.string().min(min).max(max));

const short = text(1, 300);
const phone = z.string().transform(normalizeText).pipe(z.string().regex(PHONE));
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

const iban = z
  .string()
  .transform((s) => normalizeText(s).replace(/\s+/g, ""))
  .pipe(z.union([z.literal(""), z.string().regex(IBAN)]));

const signerShape = {
  nume: text(3, 120),
  dataNasterii: birthDate,
  cetatenie: short,
  domiciliu: short,
  telefon: phone,
  email,
  sursa: short,
};

/** Exactly the template's `signerKeys` (all required except `sursa`); unknown keys rejected. */
export function signerFieldsSchema(kind: DocKind) {
  const shape: Record<string, z.ZodType> = {};
  for (const key of getTemplate(kind).signerKeys) {
    shape[key] = key === "sursa" ? signerShape.sursa.optional() : signerShape[key];
  }
  return z.object(shape).strict();
}

/** Exactly the template's `dealKeys`, each optional text up to 300 chars; unknown keys rejected. */
export function dealFieldsSchema(kind: DocKind) {
  const shape: Record<string, z.ZodType> = {};
  for (const key of getTemplate(kind).dealKeys) {
    shape[key] = (key === "iban" ? iban : text(0, 300)).optional();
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

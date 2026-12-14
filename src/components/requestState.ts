import { ApiError, type RequestInput } from "../lib/api";
import { requestInputSchema } from "../lib/documente/schema";
import type { RequestKind } from "../lib/documente/api-types";

export interface FormValues {
  kind: RequestKind;
  nume: string;
  telefon: string;
  email: string;
  mesaj: string;
  consent: boolean;
}

const MESSAGE: Record<string, string> = {
  nume: "Scrie numele complet.",
  telefon: "Număr de telefon invalid (ex. 0722 123 456; din străinătate, cu prefixul țării, ex. +49 30 1234567).",
  email: "Adresă de email invalidă.",
  mesaj: "Mesajul e prea lung (maximum 1000 de caractere).",
  consent: "Bifează acordul ca să trimiți cererea.",
  turnstile: "Verificarea anti-spam nu s-a terminat. Așteaptă o clipă sau bifează căsuța de verificare, apoi apasă din nou „Trimite cererea”.",
};

/** The body the Worker expects. The honeypot `website` is sent as typed (humans never see it, so it is ""); an empty message is left out. */
export function buildRequest(v: FormValues, turnstileToken: string, p: { slug: string; title: string }, website = "") {
  const mesaj = v.mesaj.trim();
  return {
    kind: v.kind,
    propertySlug: p.slug,
    propertyTitle: p.title,
    nume: v.nume,
    telefon: v.telefon,
    email: v.email,
    ...(mesaj ? { mesaj } : {}),
    consent: v.consent as true,
    turnstileToken,
    website,
  } satisfies RequestInput;
}

/** Field name -> Romanian message; empty when the form can be sent. Same schema as the Worker. */
export function validateRequest(v: FormValues, turnstileToken: string): Record<string, string> {
  const out: Record<string, string> = {};
  const r = requestInputSchema.safeParse(buildRequest(v, turnstileToken || "-", { slug: "-", title: "-" }));
  if (!r.success) {
    for (const i of r.error.issues) {
      const k = String(i.path[0] ?? "");
      if (k && k !== "turnstileToken" && !(k in out)) out[k] = MESSAGE[k] ?? "Valoare invalidă.";
    }
  }
  if (!turnstileToken) out.turnstile = MESSAGE.turnstile;
  return out;
}

/** A Turnstile token works once, so after any failed submit the widget must be reset. */
export function describeSubmitError(e: unknown): { message: string; resetTurnstile: boolean } {
  if (e instanceof ApiError) {
    switch (e.code) {
      case "turnstile":
        return { message: "Verificarea anti-spam a eșuat. Încearcă din nou.", resetTurnstile: true };
      case "prea_multe":
        return { message: "Prea multe cereri de la tine. Încearcă din nou peste o oră.", resetTurnstile: true };
      case "invalid":
        return { message: "Verifică datele introduse și încearcă din nou.", resetTurnstile: true };
      case "retea":
      case "indisponibil":
        return { message: e.mesaj, resetTurnstile: true };
    }
  }
  return { message: "A apărut o eroare. Încearcă din nou.", resetTurnstile: true };
}

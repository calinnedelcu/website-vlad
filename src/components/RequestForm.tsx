"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createRequest } from "@/lib/api";
import { site } from "@/lib/site";
import { BUTTON, BUTTON_LINE, INPUT } from "@/components/admin/ui";
import { buildRequest, describeSubmitError, validateRequest, type FormValues } from "./requestState";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;
/** Cloudflare's script is added once, and only when a visitor opens the form. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    s.onerror = () => {
      loading = null; // allow a retry on the next open
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

const EMPTY: FormValues = { kind: "vizionare", nume: "", telefon: "", email: "", mesaj: "", consent: false };

/** Cerere de vizionare / rezervare pentru o proprietate disponibilă. Se trimite la Worker; fără API sau fără cheie Turnstile nu se afișează. */
export function RequestForm({ slug, title }: { slug: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [token, setToken] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const inflight = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || done || !SITE_KEY) return;
    let cancelled = false;
    loadTurnstile()
      .then((t) => {
        if (cancelled || !box.current || widget.current !== null) return;
        widget.current = t.render(box.current, {
          sitekey: SITE_KEY,
          callback: (v: string) => setToken(v),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => !cancelled && setError("Verificarea anti-spam nu s-a încărcat. Reîncarcă pagina sau scrie-i lui Vlad pe WhatsApp."));
    return () => {
      cancelled = true;
      if (widget.current !== null) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [open, done]);

  if (!SITE_KEY) return null;

  const errors = validateRequest(values, token);
  const set = <K extends keyof FormValues>(k: K, v: FormValues[K]) => setValues((p) => ({ ...p, [k]: v }));
  const touch = (k: string) => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k: string) => (touched[k] ? errors[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ nume: true, telefon: true, email: true, consent: true, turnstile: true });
    if (Object.keys(errors).length > 0 || inflight.current) return;
    inflight.current = true;
    setBusy(true);
    setError(null);
    try {
      await createRequest(buildRequest(values, token, { slug, title }, honeypot.current?.value ?? ""));
      setDone(true);
    } catch (err) {
      const d = describeSubmitError(err);
      setError(d.message);
      if (d.resetTurnstile) {
        setToken("");
        if (widget.current !== null) window.turnstile?.reset(widget.current);
      }
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="border-line mt-3 border p-5" role="status">
        <p className="font-display text-xl">Mulțumim, Vlad vă contactează în curând.</p>
        <a href={site.contact.whatsapp} target="_blank" rel="noreferrer" className={`${BUTTON} mt-4 block text-center`}>
          Scrie pe WhatsApp
        </a>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${BUTTON_LINE} text-center`}>
        Rezervă / Programează vizionare
      </button>
    );
  }

  const field = (k: "nume" | "telefon" | "email", label: string, type: string, auto: string) => (
    <label className="block text-sm">
      {label}
      <input
        className={INPUT}
        type={type}
        autoComplete={auto}
        inputMode={k === "telefon" ? "tel" : undefined}
        value={values[k]}
        disabled={busy}
        onChange={(e) => set(k, e.target.value)}
        onBlur={() => touch(k)}
        aria-invalid={show(k) ? true : undefined}
        aria-describedby={show(k) ? `rq-err-${k}` : undefined}
      />
      {show(k) && (
        <span id={`rq-err-${k}`} className="text-bronze mt-1 block text-sm">
          {errors[k]}
        </span>
      )}
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="border-line mt-3 space-y-4 border p-5">
      <fieldset className="flex gap-6 text-sm" disabled={busy}>
        <legend className="mb-2">Ce dorești?</legend>
        {(["vizionare", "rezervare"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name="kind" checked={values.kind === k} onChange={() => set("kind", k)} />
            {k === "vizionare" ? "Vizionare" : "Rezervare"}
          </label>
        ))}
      </fieldset>

      {field("nume", "Nume și prenume", "text", "name")}
      {field("telefon", "Telefon", "tel", "tel")}
      {field("email", "Email", "email", "email")}

      <label className="block text-sm">
        Mesaj (opțional)
        <textarea
          className={INPUT}
          rows={3}
          maxLength={1000}
          value={values.mesaj}
          disabled={busy}
          onChange={(e) => set("mesaj", e.target.value)}
        />
      </label>

      {/* Capcană pentru roboți: ascuns oamenilor, trimis mereu gol. */}
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" defaultValue="" />

      <div>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0"
            checked={values.consent}
            disabled={busy}
            onChange={(e) => set("consent", e.target.checked)}
          />
          <span>
            Sunt de acord să fiu contactat și cu prelucrarea datelor conform{" "}
            <Link href="/confidentialitate/" target="_blank" className="link-underline">
              paginii de confidențialitate
            </Link>
            .
          </span>
        </label>
        {show("consent") && <p className="text-bronze mt-1 text-sm">{errors.consent}</p>}
      </div>

      <div ref={box} />
      {show("turnstile") && (
        <p className="text-bronze text-sm" role="alert">
          {errors.turnstile}
        </p>
      )}

      {error && (
        <p className="text-bronze text-sm" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <button type="submit" className={BUTTON} disabled={busy}>
          {busy ? "Se trimite…" : "Trimite cererea"}
        </button>
        <button type="button" className={BUTTON_LINE} disabled={busy} onClick={() => setOpen(false)}>
          Renunță
        </button>
      </div>
    </form>
  );
}

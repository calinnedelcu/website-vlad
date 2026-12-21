"use client";

import { useState } from "react";
import { BUTTON, BUTTON_LINE, fmtDateTime } from "./ui";
import { whatsappLink } from "./whatsapp";

/** A private link with "Trimite pe WhatsApp" and copy. Only rendered while the plain token is known. */
export function ShareLink({ label, url, message, expiresAt, phone }: { label: string; url: string; message: string; expiresAt: string; phone?: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
      setTimeout(() => setCopied(null), 2500);
    } catch {
      setCopied("no");
    }
  };

  return (
    <div className="border-line border p-4">
      <p className="text-ink text-sm font-medium">{label}</p>
      <input
        readOnly
        aria-label={`Link ${label.toLowerCase()}`}
        className="border-line bg-paper-deep/40 text-ink mt-2 block w-full border px-3 py-2 text-sm"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <p className="text-muted mt-2 text-xs">Valabil până la {fmtDateTime(expiresAt)}.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <a className={BUTTON} href={whatsappLink(phone, message)} target="_blank" rel="noreferrer">
          Trimite pe WhatsApp
        </a>
        <button type="button" className={BUTTON_LINE} onClick={copy}>
          {copied === "yes" ? "Copiat" : "Copiază linkul"}
        </button>
      </div>
      {copied === "no" && (
        <p className="text-bronze mt-2 text-sm" role="alert">
          Nu am putut copia. Selectează linkul de mai sus și copiază-l manual.
        </p>
      )}
    </div>
  );
}

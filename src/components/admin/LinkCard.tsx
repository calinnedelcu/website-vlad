"use client";

import { useState } from "react";
import type { DocKind, SignerRole } from "../../lib/documente";
import { ROLE_LABEL } from "./state";
import { BUTTON, BUTTON_LINE, fmtDateTime } from "./ui";
import { signerUrl, whatsappLink, whatsappMessage } from "./whatsapp";

/** One signer link with "Trimite pe WhatsApp" and copy. Only rendered while the plain token is known. */
export function LinkCard({
  kind,
  role,
  token,
  expiresAt,
  phone,
  propertyTitle,
  download = false,
}: {
  kind: DocKind;
  role: SignerRole;
  token: string;
  expiresAt: string;
  phone?: string;
  propertyTitle: string;
  /** The signer already signed: the link only downloads the finished copy. */
  download?: boolean;
}) {
  const url = signerUrl(token, kind);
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
      <p className="text-ink text-sm font-medium">{ROLE_LABEL[role]}</p>
      <input
        readOnly
        aria-label={`Link ${ROLE_LABEL[role].toLowerCase()}`}
        className="border-line bg-paper-deep/40 text-ink mt-2 block w-full border px-3 py-2 text-sm"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <p className="text-muted mt-2 text-xs">Valabil până la {fmtDateTime(expiresAt)}.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <a className={BUTTON} href={whatsappLink(phone, whatsappMessage(propertyTitle, url, download))} target="_blank" rel="noreferrer">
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

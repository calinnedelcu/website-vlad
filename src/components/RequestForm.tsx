"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { BUTTON_LINE } from "@/components/admin/ui";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/** The form (with zod and the templates) is downloaded only when a visitor opens it, so property pages stay as light as before. */
const Panel = dynamic(() => import("./RequestFormPanel").then((m) => m.RequestFormPanel), {
  ssr: false,
  loading: () => <p className="text-sm">Se încarcă formularul…</p>,
});

/** Cerere de vizionare / rezervare pentru o proprietate disponibilă. Fără cheie Turnstile nu se afișează. */
export function RequestForm({ slug, title }: { slug: string; title: string }) {
  const [open, setOpen] = useState(false);
  if (!SITE_KEY) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${BUTTON_LINE} text-center`}>
        Rezervă / Programează vizionare
      </button>
    );
  }
  return <Panel slug={slug} title={title} onClose={() => setOpen(false)} />;
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { site } from "../../lib/site";
import { ExportButton } from "./ExportButton";
import { BUTTON } from "./ui";

export const SEARCH_ID = "cauta";
const ITEM = "text-ink-soft hover:text-ink block w-full py-3 text-left text-sm disabled:opacity-40 md:w-auto md:py-2";

/** The admin's own header. On phones the actions sit behind "Meniu"; they stay mounted, so a running export survives closing it. */
export function AdminHeader({ onSignOut }: { onSignOut: () => void }) {
  const home = /^\/admin\/?$/.test(usePathname() ?? "");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="border-line relative -mx-5 mb-8 flex items-center justify-between gap-6 border-b px-5 py-3 md:-mx-10 md:px-10">
      <Link href={home ? "/" : "/admin/"} className="font-display py-1 text-xl tracking-tight md:text-2xl">
        {home ? site.name : "← Panou"}
      </Link>
      <div className="flex gap-5 md:hidden">
        {home && (
          <button type="button" className="text-ink-soft py-2 text-sm" onClick={() => document.getElementById(SEARCH_ID)?.focus()}>
            Caută
          </button>
        )}
        <button type="button" className="text-ink-soft py-2 text-sm" aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen((o) => !o)}>
          {open ? "Închide" : "Meniu"}
        </button>
      </div>
      <nav
        id="admin-nav"
        aria-label="Administrare"
        className={`${open ? "block" : "hidden"} border-line bg-paper absolute inset-x-0 top-full z-40 border-b px-5 py-2 md:static md:flex md:items-center md:gap-6 md:border-0 md:p-0`}
      >
        <ExportButton className={ITEM} onMessage={() => setOpen(true)} />
        <button type="button" className={ITEM} onClick={onSignOut}>
          Deconectare
        </button>
        <Link href="/admin/acte/" className={ITEM} onClick={close}>
          Cere acte
        </Link>
        <Link href="/admin/nou/" className={`${BUTTON} my-2 block text-center md:my-0`} onClick={close}>
          Document nou
        </Link>
      </nav>
    </header>
  );
}

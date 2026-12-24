"use client";

import { useEffect, useRef, useState } from "react";

/** A "⋯" button that opens a short list of actions. Closes on a choice, a click elsewhere or Escape. */
export function Menu({ label, children, className = "" }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className={`relative ${className}`}>
      <button ref={button} type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-ink-soft hover:text-ink -mr-2 px-2 py-2 text-sm whitespace-nowrap">
        {label}
      </button>
      {open && (
        <div
          onClick={() => {
            setOpen(false);
            button.current?.focus(); // the chosen item disappears; a dialog gives the focus back here
          }}
          className="border-line bg-paper absolute top-full right-0 z-40 w-60 border py-1 shadow-sm"
        >
          {children}
        </div>
      )}
    </div>
  );
}

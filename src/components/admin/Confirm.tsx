"use client";

import { useEffect, useRef, useState } from "react";
import { BUTTON, BUTTON_DANGER, BUTTON_LINE } from "./ui";

interface Props {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  /** An extra checkbox (e.g. "delete the request too"); its state is passed to `onConfirm`. */
  option?: string;
  danger?: boolean;
  /** Throw (or return a message) to keep the dialog open with an error. */
  onConfirm: (option: boolean) => Promise<string | void>;
  onCancel: () => void;
}

/** Modal confirmation on a native `<dialog>` (focus trap and Escape come with it). Mount it only while open. */
export function Confirm({ title, children, confirmLabel, option, danger, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const msg = await onConfirm(checked);
      if (msg) {
        setError(msg);
        setBusy(false);
      }
    } catch {
      setError("A apărut o eroare. Încearcă din nou.");
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="border-line bg-paper text-ink m-auto w-[min(32rem,calc(100%-2rem))] border p-6 backdrop:bg-black/50"
    >
      <h2 id="confirm-title" className="display-md text-xl">
        {title}
      </h2>
      <div className="text-ink-soft mt-3 space-y-3 text-sm">{children}</div>
      {option && (
        <label className="text-ink mt-4 flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={checked} disabled={busy} onChange={(e) => setChecked(e.target.checked)} />
          {option}
        </label>
      )}
      {error && (
        <p className="text-bronze mt-4 text-sm" role="alert">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className={BUTTON_LINE} disabled={busy} onClick={onCancel}>
          Renunță
        </button>
        <button type="button" className={danger ? BUTTON_DANGER : BUTTON} disabled={busy} onClick={go}>
          {busy ? "Se execută…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

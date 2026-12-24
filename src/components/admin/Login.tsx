"use client";

import Link from "next/link";
import { useState } from "react";
import { adminLogin, ApiError } from "../../lib/api";
import { site } from "../../lib/site";
import { BUTTON, INPUT } from "./ui";

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminLogin(password);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.mesaj : "A apărut o eroare. Încearcă din nou.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-6 pt-[18vh]">
      <div>
        <Link href="/" className="text-muted text-sm underline-offset-4 hover:underline">
          {site.name}
        </Link>
        <h1 className="display-md text-ink mt-1">Administrare</h1>
      </div>
      <label className="text-ink-soft block text-sm">
        Parola
        <input
          className={INPUT}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && (
        <p className="text-bronze text-sm" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${BUTTON} w-full`} disabled={busy || !password}>
        {busy ? "Se verifică…" : "Intră"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { adminLogin, ApiError } from "../../lib/api";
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
    <form onSubmit={submit} className="max-w-sm space-y-5">
      <h1 className="display-md text-ink">Administrare</h1>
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
      <button type="submit" className={BUTTON} disabled={busy || !password}>
        {busy ? "Se verifică…" : "Intră"}
      </button>
    </form>
  );
}

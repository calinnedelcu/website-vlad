"use client";

import { createContext, useCallback, useContext, useState, useSyncExternalStore } from "react";
import { adminLogout, ApiError, apiAvailable, getAdminToken } from "../../lib/api";
import { AdminHeader } from "./AdminHeader";
import { Login } from "./Login";

interface Admin {
  /** Message for an error; a 401 sends the user back to the login form. */
  fail: (e: unknown) => string;
}
const Ctx = createContext<Admin | null>(null);
export const useAdmin = (): Admin => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAdmin outside AdminShell");
  return c;
};

type Gate = "checking" | "unavailable" | "login" | "in";
const noop = () => () => {};

/** Login gate and header around every admin page. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  // false while rendering the static HTML and hydrating, true afterwards: the token only exists in the browser.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [forced, setForced] = useState<"in" | "login" | null>(null);
  const gate: Gate = !hydrated ? "checking" : !apiAvailable() ? "unavailable" : (forced ?? (getAdminToken() ? "in" : "login"));

  const fail = useCallback((e: unknown): string => {
    if (e instanceof ApiError) {
      if (e.status === 401) setForced("login");
      return e.mesaj;
    }
    return "A apărut o eroare. Încearcă din nou.";
  }, []);

  if (gate === "checking") return <p role="status" className="pt-24">Se încarcă…</p>;
  if (gate === "unavailable") {
    return (
      <div role="status" className="pt-24">
        <h1 className="display-md text-ink">Indisponibil</h1>
        <p className="text-ink-soft mt-4">Administrarea nu este disponibilă: site-ul nu e conectat la serviciul de documente.</p>
      </div>
    );
  }
  if (gate === "login") return <Login onDone={() => setForced("in")} />;

  const signOut = async () => {
    await adminLogout().catch(() => undefined);
    setForced("login");
  };
  return (
    <Ctx.Provider value={{ fail }}>
      <AdminHeader onSignOut={signOut} />
      {children}
    </Ctx.Provider>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "./AdminShell";

/** Runs `load` on mount and whenever it changes (pass a `useCallback`). `reload` runs it again, keeping the old data meanwhile and if it fails. */
export function useLoad<T>(load: () => Promise<T>) {
  const { fail } = useAdmin();
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    let off = false;
    load().then(
      (data) => !off && setState({ data, error: null }),
      (e) => !off && setState((s) => ({ data: s.data, error: fail(e) })),
    );
    return () => {
      off = true;
    };
  }, [load, n, fail]);
  const reload = useCallback(() => setN((v) => v + 1), []);
  return { ...state, reload };
}

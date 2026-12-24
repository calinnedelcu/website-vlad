"use client";

export interface Tab<K extends string> {
  key: K;
  label: string;
  count?: number;
}

/** Filters in a line that wraps, so none is hidden past the edge of a phone. */
export function Tabs<K extends string>({ tabs, active, onChange, label }: { tabs: Tab<K>[]; active: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-5 gap-y-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          aria-pressed={t.key === active}
          onClick={() => onChange(t.key)}
          className={`border-b py-2 text-sm ${t.key === active ? "border-ink text-ink" : "text-muted hover:text-ink border-transparent"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="nums text-muted ml-1.5 text-xs">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

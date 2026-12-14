"use client";

export interface Tab<K extends string> {
  key: K;
  label: string;
  count?: number;
}

export function Tabs<K extends string>({ tabs, active, onChange }: { tabs: Tab<K>[]; active: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="border-line -mx-5 flex gap-1 overflow-x-auto border-b px-5 md:mx-0 md:px-0">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={t.key === active}
          onClick={() => onChange(t.key)}
          className={`-mb-px shrink-0 border-b-2 px-4 py-3 text-sm ${
            t.key === active ? "border-ink text-ink" : "text-muted hover:text-ink border-transparent"
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className="text-muted ml-2 text-xs">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

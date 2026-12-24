/** A titled block of data, folded until asked for. */
export function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-line border-b">
      <summary className="text-ink flex cursor-pointer list-none items-center justify-between py-4 [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-muted group-open:hidden">+</span>
        <span aria-hidden className="text-muted hidden group-open:inline">−</span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

import { BUTTON } from "./ui";

/** A visible "Alege fișierul PDF" button over the browser's own file input, with the chosen file's name beside it. */
export function PdfPicker({ label, fileName, disabled, onPick }: { label: string; fileName?: string; disabled?: boolean; onPick: (file: File | undefined) => void }) {
  return (
    <div className="text-ink-soft text-sm">
      {label}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className={`${BUTTON} inline-block cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40`}>
          Alege fișierul PDF
          <input
            type="file"
            accept="application/pdf"
            className="sr-only"
            disabled={disabled}
            onChange={(e) => {
              onPick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-ink">{fileName ?? "Niciun fișier ales"}</span>
      </div>
    </div>
  );
}

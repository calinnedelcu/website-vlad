import type { SignerRole } from "../../lib/documente";
import type { SignerState } from "../../lib/documente/api-types";
import { ROLE_LABEL } from "./state";

/** The line a person signs on: inked once they did, dashed until then. The ink is the same drawing for everybody. */
export function SignatureLine({ signed, className }: { signed: boolean; className: string }) {
  return (
    <span aria-hidden className={`block border-b ${signed ? "border-ink" : "border-bronze border-dashed"} ${className}`}>
      {signed && (
        <svg viewBox="0 0 120 20" preserveAspectRatio="xMinYMax meet" className="block h-full w-full">
          <path
            d="M4 15c5-13 9-14 9-7s-5 10-3 9 7-9 10-8-1 7 2 6 6-7 9-6 0 6 3 5 5-13 9-12-5 14-1 13 7-7 11-6 1 5 6 4 12-3 22-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
}

/** Who signed and who did not, for a list row. */
export function SignatureLines({ signers }: { signers: { role: SignerRole; state: SignerState }[] }) {
  return (
    <span className="mt-2 flex gap-4">
      {signers.map(({ role, state }) => (
        <span key={role} className={`max-w-32 flex-1 text-xs ${state === "signed" ? "text-ink-soft" : "text-bronze"}`}>
          <SignatureLine signed={state === "signed"} className="mb-1 h-5" />
          {role === "agentie" ? "Tu" : ROLE_LABEL[role]}
          <span className="sr-only">{state === "signed" ? ": a semnat" : ": nu a semnat"}</span>
        </span>
      ))}
    </span>
  );
}

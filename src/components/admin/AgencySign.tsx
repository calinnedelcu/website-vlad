"use client";

import { useRef, useState } from "react";
import { ApiError, signAsAgency } from "../../lib/api";
import { canonicalText, getTemplate, sha256Hex, type DocData, type SignerFields } from "../../lib/documente";
import type { DocDetail } from "../../lib/documente/api-types";
import { signerFieldsSchema } from "../../lib/documente/schema";
import { VERSION_MESSAGE } from "../../lib/pdf/input";
import { ContractPreview } from "../semnare/ContractPreview";
import { DocumentView } from "../semnare/DocumentView";
import { SignatureCanvas, type SignatureValue } from "../semnare/SignatureCanvas";
import { signatureOk } from "../semnare/signature";
import { signatureProblem } from "../semnare/state";
import { useAdmin } from "./AdminShell";
import { loadOriginal } from "./files";
import { BUTTON, INPUT } from "./ui";

/** Vlad signs a contract for the agency: name, consent and signature, hashed exactly as the signing page does. */
export function AgencySign({ doc, onSigned }: { doc: DocDetail; onSigned: () => void }) {
  const { fail } = useAdmin();
  const [nume, setNume] = useState("Vlad Nedelcu");
  const [consent, setConsent] = useState(false);
  const [sig, setSig] = useState<SignatureValue>({ png: null, points: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef(false);
  // Used only for an uploaded contract. The file never changes, so one loader serves the panel even when the page reloads `doc`. Signing opens only after the upload.
  const [loadFile] = useState(() => async () => (await loadOriginal(doc))!);

  const parsed = signerFieldsSchema(doc.kind, "agentie").safeParse({ nume });
  // What is shown is what gets hashed: the deal and the agency's own name, never the owner's data.
  const data: DocData = {
    template: getTemplate(doc.kind),
    deal: doc.dealFields,
    signers: { agentie: (parsed.success ? parsed.data : { nume }) as unknown as SignerFields },
  };
  const sigProblem = signatureProblem(sig.points, sig.png);
  const ready = parsed.success && consent && signatureOk(sig.points, sig.png) && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.success || !sig.png || !ready || inflight.current) return;
    if (doc.templateVersion !== getTemplate(doc.kind).version) return setError(VERSION_MESSAGE);
    inflight.current = true;
    setBusy(true);
    setError(null);
    try {
      const fields = parsed.data as Record<string, string>;
      const textSha256 = await sha256Hex(canonicalText(data, "agentie"));
      await signAsAgency(doc.documentId, { fields, consent: true, signaturePng: sig.png, points: sig.points, textSha256 });
      onSigned();
    } catch (err) {
      // A double tap or a retry whose first call was stored: the agency has signed, which is what was wanted.
      if (err instanceof ApiError && err.code === "deja_semnat") onSigned();
      else setError(fail(err));
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="border-line space-y-4 border p-4">
      {doc.kind === "contract_proprietar" ? <ContractPreview load={loadFile} /> : <DocumentView data={data} role="agentie" />}
      <label className="text-ink-soft block text-sm">
        Numele reprezentantului agenției
        <input className={INPUT} value={nume} disabled={busy} onChange={(e) => setNume(e.target.value)} />
      </label>
      {!parsed.success && <p className="text-bronze text-sm">Scrie numele reprezentantului (cel puțin 3 caractere).</p>}
      <label className="text-ink flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} />
        Am citit contractul și sunt de acord cu el.
      </label>
      <div>
        <p className="text-ink-soft mb-2 text-sm">Semnătura (desenează cu degetul sau cu mouse-ul)</p>
        <SignatureCanvas onChange={setSig} disabled={busy} />
        {sigProblem && (
          <p className="text-bronze mt-2 text-sm" role="alert">
            {sigProblem}
          </p>
        )}
      </div>
      {error && (
        <p className="text-bronze" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={BUTTON} disabled={!ready}>
        {busy ? "Se trimite…" : "Semnează"}
      </button>
    </form>
  );
}

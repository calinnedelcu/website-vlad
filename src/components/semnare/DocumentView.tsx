import { renderBlocks, type DocData, type SignerRole } from "../../lib/documente";

/** The document text as the signer will sign it (the same blocks that feed the hash). */
export function DocumentView({ data, role }: { data: DocData; role: SignerRole }) {
  return (
    <article className="border-line bg-paper-deep/40 max-h-[60vh] overflow-y-auto border p-5 text-[0.92rem] leading-relaxed">
      {renderBlocks(data, role).map((b, i) =>
        b.t === "heading" ? (
          <h2 key={i} className="text-ink mt-5 text-base font-semibold first:mt-0">
            {b.text}
          </h2>
        ) : (
          <p key={i} className="text-ink-soft mt-2 whitespace-pre-line">
            {b.text}
          </p>
        ),
      )}
    </article>
  );
}

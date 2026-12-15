import { normalizeText } from "./text";
import { ROLE_UPPER, type Block, type DocData, type SignerRole } from "./types";

/** Fills `{deal.x}` / `{signer.x}`; a missing value renders empty. */
function fill(text: string, d: DocData, role?: SignerRole): string {
  return text.replace(/\{(deal|signer)\.(\w+)\}/g, (_, scope: string, key: string) => {
    const v =
      scope === "deal"
        ? d.deal[key]
        : role && (d.signers[role] as Record<string, string | undefined> | undefined)?.[key];
    return normalizeText(v ?? "");
  });
}

/** `withheld`: parties who signed but whose data a partly signed download must not show (never used for hashing). */
export function renderBlocks(d: DocData, viewer?: SignerRole, withheld: SignerRole[] = []): { t: Block["t"]; text: string }[] {
  return d.template.blocks.map((b) => {
    if (b.t !== "signer") return { t: b.t, text: fill(b.text, d) };
    if (withheld.includes(b.role)) {
      return { t: b.t, text: `Date completate de ${ROLE_UPPER[b.role]}; apar în documentul final.` };
    }
    if (!d.signers[b.role] && b.role !== viewer) {
      return { t: b.t, text: `Se completează de ${ROLE_UPPER[b.role]}` };
    }
    return { t: b.t, text: fill(b.text, d, b.role) };
  });
}

export function canonicalText(d: DocData, viewer?: SignerRole): string {
  return d.template.version + "\n" + renderBlocks(d, viewer).map((b) => b.text).join("\n");
}

export async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

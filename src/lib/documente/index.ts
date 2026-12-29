import { contractInchiriere } from "./templates/contract-inchiriere";
import { contractProprietar } from "./templates/contract-proprietar";
import { contractReprezentare } from "./templates/contract-reprezentare";
import { fisaVizionare } from "./templates/fisa-vizionare";
import { ofertaCumparare } from "./templates/oferta-cumparare";
import { rezervareInchiriere } from "./templates/rezervare-inchiriere";
import { rezervareVanzare } from "./templates/rezervare-vanzare";
import { fisaVizionareV1 } from "./templates/vechi/fisa-vizionare-v1";
import { rezervareVanzareV2 } from "./templates/vechi/rezervare-vanzare-v2";
import type { DocKind, SignerFields, SignerRole, Template } from "./types";

export const templates: Record<DocKind, Template> = {
  fisa_vizionare: fisaVizionare,
  rezervare_vanzare: rezervareVanzare,
  rezervare_inchiriere: rezervareInchiriere,
  contract_inchiriere: contractInchiriere,
  contract_proprietar: contractProprietar,
  contract_reprezentare: contractReprezentare,
  oferta_cumparare: ofertaCumparare,
};

export function getTemplate(kind: DocKind): Template {
  return templates[kind];
}

/** The fields a role fills in: its own list when the template has one, else `signerKeys`. */
export function signerKeysFor(t: Template, role: SignerRole): (keyof SignerFields)[] {
  return t.roleKeys?.[role] ?? t.signerKeys;
}

/** Earlier versions kept so documents signed on them still render. Add one here before changing a template's text. */
const older: Template[] = [rezervareVanzareV2, fisaVizionareV1];

/** The template a document was made with, current or older; undefined when that version is not kept. */
export function templateByVersion(version: string): Template | undefined {
  return [...Object.values(templates), ...older].find((t) => t.version === version);
}

export * from "./types";
export { normalizeText } from "./text";
export { canonicalText, renderBlocks, sha256Hex } from "./canonical";

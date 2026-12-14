import { fisaVizionare } from "./templates/fisa-vizionare";
import { rezervareInchiriere } from "./templates/rezervare-inchiriere";
import { rezervareVanzare } from "./templates/rezervare-vanzare";
import type { DocKind, Template } from "./types";

export const templates: Record<DocKind, Template> = {
  fisa_vizionare: fisaVizionare,
  rezervare_vanzare: rezervareVanzare,
  rezervare_inchiriere: rezervareInchiriere,
};

export function getTemplate(kind: DocKind): Template {
  return templates[kind];
}

export * from "./types";
export { normalizeText } from "./text";
export { canonicalText, renderBlocks, sha256Hex } from "./canonical";

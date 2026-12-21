/** Requests for papers ("Documente primite"): what the site and the Worker share. */

export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_FILES = 40;
export const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
export const MAX_ITEMS = 20;

export const FILE_TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" } as const;
export type FileType = keyof typeof FILE_TYPES;

export interface CollectedFile {
  id: string;
  /** Index in `items`. */
  item: number;
  type: FileType;
  size: number;
  uploadedAt: string;
}
export interface CollectionSummary {
  id: string;
  propertyTitle: string;
  personName: string | null;
  createdAt: string;
  items: string[];
  /** How many of the papers have at least one file. */
  received: number;
}
export interface CollectionDetail extends Omit<CollectionSummary, "received"> {
  phone: string | null;
  expiresAt: string;
  files: CollectedFile[];
}
/** What the link shows; no name, phone or file contents. */
export interface UploadInfo {
  propertyTitle: string;
  items: string[];
  files: CollectedFile[];
}

const MAGIC: [FileType, number[]][] = [
  ["application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
];
/** The type by the first bytes; null for anything that is not a PDF, JPEG or PNG. */
export const sniffType = (bytes: Uint8Array): FileType | null =>
  MAGIC.find(([, magic]) => magic.every((b, i) => bytes[i] === b))?.[0] ?? null;

export const DEFAULT_ITEMS = {
  vanzare: [
    "Act de proprietate",
    "Extras de carte funciară",
    "Documentație cadastrală",
    "Certificat de performanță energetică",
    "Certificat de atestare fiscală",
    "Adeverință de la asociația de proprietari",
    "Ultimele chitanțe la utilități și întreținere",
    "Poliță PAD",
    "Act de identitate",
  ],
  inchiriere: [
    "Act de proprietate",
    "Certificat de performanță energetică",
    "Ultimele chitanțe la utilități și întreținere",
    "Poliță PAD",
    "Act de identitate",
  ],
} as const;

/** One paper per line: trimmed, no empty lines, no repeats. */
export const parseItems = (text: string): string[] => [
  ...new Set(text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)),
];

/** "Act de proprietate 2.pdf": the paper's name and the file's position among that paper's files. */
export function downloadName(items: string[], files: CollectedFile[], file: CollectedFile): string {
  const n = files.filter((f) => f.item === file.item).findIndex((f) => f.id === file.id) + 1;
  const base = (items[file.item] ?? "Document").replace(/[\\/:*?"<>|]/g, "-");
  return `${base} ${n}.${FILE_TYPES[file.type]}`;
}

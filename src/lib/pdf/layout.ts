import { renderBlocks, ROLE_UPPER, type DocData, type SignerRole } from "../documente";

export interface Evidence {
  documentId: string;
  documentSha256: string;
  /** Not everyone has signed yet: every page is marked and the evidence leaves out phones, IPs and the hash. */
  inProgress?: boolean;
  signers: { role: SignerRole; nume: string; signedAt: string /* ISO */; telefon: string; ip: string }[];
}

/**
 * One line of a page. Units are PDF points, measured from the top-left of the page.
 * Text lines: `y` is the baseline. Image lines (`image` set, `text` empty): `y` is the top of the box.
 */
export interface PageLine {
  text: string;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  image?: { role: SignerRole; width: number; height: number };
  /** Drawn in red: the in-progress mark. */
  warn?: boolean;
}

export const IN_PROGRESS_MARK = "ÎN CURS DE SEMNARE – nu este documentul final";

export type Measure = (text: string, size: number, bold: boolean) => number;

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN_X = 56;
/** Space reserved for the agency header / footer that `render.ts` draws on every page. */
export const BODY_TOP = 92;
export const BODY_BOTTOM = PAGE_HEIGHT - 64;

const BODY = 9.5;
const HEADING = 11;
const TITLE = 13;
const SMALL = 8.5;
const LEADING = 1.4;
const SIG_W = 150;
const SIG_H = 60;

export const ROLE_LABEL = ROLE_UPPER;

/** `29.03.2026, 11:30` in Europe/Bucharest. */
export function formatBucharest(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}.${p("month")}.${p("year")}, ${p("hour")}:${p("minute")}`;
}

/** Greedy word wrap; a word wider than the line is split by characters. */
function wrap(text: string, size: number, bold: boolean, width: number, measure: Measure): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    const flush = () => {
      out.push(line);
      line = "";
    };
    for (const word of para.split(/ +/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (measure(tryLine, size, bold) <= width) {
        line = tryLine;
        continue;
      }
      if (line) flush();
      let rest = word;
      while (measure(rest, size, bold) > width) {
        let n = [...rest].length - 1;
        const chars = [...rest];
        while (n > 1 && measure(chars.slice(0, n).join(""), size, bold) > width) n--;
        out.push(chars.slice(0, n).join(""));
        rest = chars.slice(n).join("");
      }
      line = rest;
    }
    flush();
  }
  return out;
}

export function layoutDocument(
  d: DocData,
  evidence: Evidence,
  measure: Measure,
  pageWidth: number,
  withheld: SignerRole[] = [],
): PageLine[][] {
  const width = pageWidth - 2 * MARGIN_X;
  const pages: PageLine[][] = [[]];
  let top = BODY_TOP; // top of the next line on the current page

  const room = () => BODY_BOTTOM - top;
  const newPage = () => {
    if (pages[pages.length - 1].length) pages.push([]);
    top = BODY_TOP;
  };
  /** Starts a new page unless `height` fits on this one. */
  const ensure = (height: number) => {
    if (height > room()) newPage();
  };
  const textLines = (text: string, size: number, bold: boolean) => wrap(text, size, bold, width, measure);
  const heightOf = (n: number, size: number) => n * size * LEADING;

  const put = (lines: string[], size: number, bold: boolean, center = false) => {
    for (const text of lines) {
      ensure(size * LEADING);
      const x = center ? MARGIN_X + (width - measure(text, size, bold)) / 2 : MARGIN_X;
      pages[pages.length - 1].push({ text, x, y: top + size, size, bold });
      top += size * LEADING;
    }
  };
  const gap = (h: number) => {
    top += h;
  };

  // The "Semnături" heading and the first signature.
  const signaturesStart = heightOf(1, HEADING) + SIG_H + heightOf(3, BODY) + 12;

  // Body. A heading never ends a page: it needs room for itself, any headings right after it and two lines of text
  // (or the start of the signatures, when the document ends on a heading).
  renderBlocks(d, undefined, withheld).forEach((b, i, blocks) => {
    if (b.t === "heading") {
      const size = i === 0 ? TITLE : HEADING;
      const lines = textLines(b.text, size, true);
      let next = 0;
      let j = i + 1;
      for (; blocks[j]?.t === "heading"; j++) next += heightOf(textLines(blocks[j].text, HEADING, true).length, HEADING) + 10;
      ensure(heightOf(lines.length, size) + next + (blocks[j] ? heightOf(2, BODY) : 10 + signaturesStart) + 10);
      gap(i === 0 ? 0 : 8);
      put(lines, size, true, i === 0);
      gap(2);
    } else {
      put(textLines(b.text, BODY, false), BODY, false);
      gap(3);
    }
  });

  // Signatures: each signer's image, name and signing time, kept together.
  gap(10);
  ensure(signaturesStart);
  put(["Semnături"], HEADING, true);
  gap(4);
  for (const s of evidence.signers) {
    if (!s.signedAt) {
      put(textLines(`${ROLE_LABEL[s.role]}: nesemnat încă`, BODY, true), BODY, true);
      gap(8);
      continue;
    }
    const label = textLines(`${ROLE_LABEL[s.role]}: ${s.nume}`, BODY, true);
    const stamp = textLines(`Semnat electronic la ${formatBucharest(s.signedAt)}`, BODY, false);
    ensure(heightOf(label.length + stamp.length, BODY) + SIG_H + 12);
    put(label, BODY, true);
    pages[pages.length - 1].push({
      text: "",
      x: MARGIN_X,
      y: top + 2,
      size: BODY,
      bold: false,
      image: { role: s.role, width: SIG_W, height: SIG_H },
    });
    top += SIG_H + 6;
    put(stamp, BODY, false);
    gap(8);
  }

  // Evidence: always the last section, never split across pages.
  const ev: { lines: string[]; size: number; bold: boolean }[] = [
    { lines: textLines("Evidența semnării", HEADING, true), size: HEADING, bold: true },
    { lines: textLines(`ID document: ${evidence.documentId}`, SMALL, false), size: SMALL, bold: false },
    {
      lines: textLines(
        `SHA-256 al textului complet: ${evidence.inProgress ? "se calculează după ultima semnătură" : evidence.documentSha256}`,
        SMALL,
        false,
      ),
      size: SMALL,
      bold: false,
    },
    ...evidence.signers.map((s) => ({
      lines: textLines(
        !s.signedAt
          ? `${ROLE_LABEL[s.role]}: nesemnat încă`
          : evidence.inProgress
            ? `${ROLE_LABEL[s.role]}: ${s.nume}, semnat la ${formatBucharest(s.signedAt)} (Europe/Bucharest)`
            : `${ROLE_LABEL[s.role]}: ${s.nume}, semnat la ${formatBucharest(s.signedAt)} (Europe/Bucharest)${s.telefon ? `, telefon ${s.telefon}` : ""}, IP ${s.ip}`,
        SMALL,
        false,
      ),
      size: SMALL,
      bold: false,
    })),
  ];
  gap(6);
  ensure(ev.reduce((h, e) => h + heightOf(e.lines.length, e.size) + 2, 0));
  for (const e of ev) {
    put(e.lines, e.size, e.bold);
    gap(2);
  }

  if (evidence.inProgress) {
    const x = (pageWidth - measure(IN_PROGRESS_MARK, 9, true)) / 2;
    for (const page of pages) page.unshift({ text: IN_PROGRESS_MARK, x, y: 85, size: 9, bold: true, warn: true });
  }
  return pages;
}

import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { asset } from "../asset";
import type { DocData, SignerRole } from "../documente";
import { BODY_BOTTOM, IN_PROGRESS_MARK, layoutDocument, MARGIN_X, PAGE_HEIGHT, PAGE_WIDTH, type Evidence } from "./layout";

const HEADER = [
  "S.C. TRIMBITASU COMEDY ESTATE S.R.L.",
  "Sediu Social: Aleea Teiul Doamnei nr. 8, bl. 23, et. 3, ap. 19, sector 2 Bucuresti",
  "Cert. Inreg. J40\\22328\\2022, cod unic RO47146976",
];
const FOOTER = "www.trimbitasu-estate.ro  |  contact@trimbitasu-estate.ro  |  +40730.928.310";

const fontCache = new Map<string, Promise<Uint8Array>>();
function loadFont(file: string): Promise<Uint8Array> {
  let p = fontCache.get(file);
  if (!p) {
    p = fetch(asset(`/fonts/${file}`)).then((r) => {
      if (!r.ok) throw new Error(`Fontul ${file} nu s-a putut încărca.`);
      return r.arrayBuffer().then((b) => new Uint8Array(b));
    });
    p.catch(() => fontCache.delete(file));
    fontCache.set(file, p);
  }
  return p;
}

function drawChrome(page: PDFPage, regular: PDFFont, bold: PDFFont, n: number, total: number) {
  const ink = rgb(0.1, 0.1, 0.1);
  HEADER.forEach((text, i) => {
    page.drawText(text, { x: MARGIN_X, y: PAGE_HEIGHT - 36 - i * 11, size: i === 0 ? 10 : 8, font: i === 0 ? bold : regular, color: ink });
  });
  const num = `Pagina ${n} din ${total}`;
  page.drawText(num, { x: PAGE_WIDTH - MARGIN_X - regular.widthOfTextAtSize(num, 8), y: PAGE_HEIGHT - 36 - 22, size: 8, font: regular, color: ink });
  page.drawLine({ start: { x: MARGIN_X, y: PAGE_HEIGHT - 72 }, end: { x: PAGE_WIDTH - MARGIN_X, y: PAGE_HEIGHT - 72 }, thickness: 0.5, color: ink });
  page.drawLine({ start: { x: MARGIN_X, y: PAGE_HEIGHT - BODY_BOTTOM + 8 }, end: { x: PAGE_WIDTH - MARGIN_X, y: PAGE_HEIGHT - BODY_BOTTOM + 8 }, thickness: 0.5, color: ink });
  const w = regular.widthOfTextAtSize(FOOTER, 8);
  page.drawText(FOOTER, { x: (PAGE_WIDTH - w) / 2, y: PAGE_HEIGHT - BODY_BOTTOM - 6, size: 8, font: regular, color: ink });
}

/** The in-progress mark, centred along the visual top of the page's visible box (CropBox, else MediaBox), whatever /Rotate says. */
function stampOriginal(page: PDFPage, font: PDFFont) {
  const { x, y, width: w, height: h } = page.getCropBox();
  const tw = font.widthOfTextAtSize(IN_PROGRESS_MARK, 8);
  const inset = 14;
  const angle = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const at = {
    0: { x: x + (w - tw) / 2, y: y + h - inset },
    90: { x: x + inset, y: y + (h - tw) / 2 },
    180: { x: x + (w + tw) / 2, y: y + inset },
    270: { x: x + w - inset, y: y + (h + tw) / 2 },
  }[angle] ?? { x: x + (w - tw) / 2, y: y + h - inset };
  page.drawText(IN_PROGRESS_MARK, { ...at, size: 8, font, color: rgb(0.7, 0.1, 0.1), rotate: degrees(angle) });
}

/**
 * A4 PDF of the document with each signer's signature image, plus the final "Evidența semnării" section.
 * With `original` (an uploaded contract), its pages come first, unchanged except for the in-progress mark in their
 * top margin; our pages follow and are numbered on their own.
 */
export async function renderPdf(
  d: DocData,
  evidence: Evidence,
  signatures: Partial<Record<SignerRole, Uint8Array>>,
  withheld: SignerRole[] = [],
  original?: Uint8Array,
): Promise<Uint8Array> {
  const [regularBytes, boldBytes] = await Promise.all([loadFont("NotoSerif-Regular.ttf"), loadFont("NotoSerif-Bold.ttf")]);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(d.template.title);
  // subset: false on purpose: pdf-lib's fontkit subsetting of these TTFs dropped most Latin glyphs (blank letters) in tests.
  const regular = await pdf.embedFont(regularBytes, { subset: false });
  const bold = await pdf.embedFont(boldBytes, { subset: false });

  if (original) {
    const src = await PDFDocument.load(original);
    for (const copied of await pdf.copyPages(src, src.getPageIndices())) {
      const page = pdf.addPage(copied);
      if (evidence.inProgress) stampOriginal(page, regular);
    }
  }

  const pages = layoutDocument(
    d,
    evidence,
    (text, size, isBold) => (isBold ? bold : regular).widthOfTextAtSize(text, size),
    PAGE_WIDTH,
    withheld,
  );

  const images: Partial<Record<SignerRole, Awaited<ReturnType<typeof pdf.embedPng>>>> = {};
  for (const [role, bytes] of Object.entries(signatures) as [SignerRole, Uint8Array][]) {
    images[role] = await pdf.embedPng(bytes);
  }

  pages.forEach((lines, i) => {
    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawChrome(page, regular, bold, i + 1, pages.length);
    for (const l of lines) {
      if (l.image) {
        const img = images[l.image.role];
        if (!img) continue;
        const scale = Math.min(l.image.width / img.width, l.image.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        page.drawImage(img, { x: l.x, y: PAGE_HEIGHT - l.y - h, width: w, height: h });
      } else if (l.text) {
        page.drawText(l.text, { x: l.x, y: PAGE_HEIGHT - l.y, size: l.size, font: l.bold ? bold : regular, color: l.warn ? rgb(0.7, 0.1, 0.1) : rgb(0.1, 0.1, 0.1) });
      }
    }
  });
  return pdf.save();
}

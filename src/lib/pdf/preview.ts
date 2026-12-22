import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import { asset } from "../asset";

/** iPhones leave a canvas blank above this many pixels. */
export const MAX_CANVAS_PIXELS = 16_777_216;

/** Scale at which to draw a page shown `cssWidth` wide: sharp when zoomed in, but bounded for phone memory. */
export function renderScale(page: { width: number; height: number }, cssWidth: number, dpr: number): number {
  const wanted = (cssWidth / page.width) * Math.min(Math.max(dpr, 2), 3);
  return Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (page.width * page.height)));
}

/** pdf.js is loaded only when there is a PDF to show; its worker and decoders are copied by scripts/copy-pdfjs.mjs. */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const base = new URL(asset(`/pdfjs/${pdfjs.version}/`), window.location.href).href;
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.js`;
  return pdfjs.getDocument({
    data: bytes,
    wasmUrl: `${base}wasm/`,
    cMapUrl: `${base}cmaps/`,
    standardFontDataUrl: `${base}standard_fonts/`,
    iccUrl: `${base}iccs/`,
  });
}

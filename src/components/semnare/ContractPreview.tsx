"use client";

import type { PDFPageProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../lib/api";
import { FileMismatchError } from "../../lib/pdf/input";
import { openPdf, renderScale } from "../../lib/pdf/preview";

const FAILED = "Nu am putut afișa contractul aici. Reîncarcă pagina ca să încerci din nou.";

/** The uploaded contract, page under page, in a box that scrolls. `load` must be stable and return the checked file. */
export function ContractPreview({ load }: { load: () => Promise<Uint8Array> }) {
  const [pages, setPages] = useState<PDFPageProxy[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let close: (() => Promise<void>) | undefined;
    (async () => {
      try {
        const bytes = await load();
        if (cancelled) return;
        const task = await openPdf(bytes);
        close = () => task.destroy();
        if (cancelled) return void close();
        const doc = await task.promise;
        const all = await Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)));
        if (!cancelled) setPages(all);
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError || e instanceof FileMismatchError ? e.message : FAILED);
      }
    })();
    return () => {
      cancelled = true;
      void close?.();
    };
  }, [load]);

  if (error) {
    return (
      <p className="text-bronze text-sm" role="alert">
        {error}
      </p>
    );
  }
  if (!pages) {
    return (
      <p className="text-muted text-sm" role="status">
        Se încarcă contractul…
      </p>
    );
  }
  return (
    <div role="region" aria-label="Contractul" tabIndex={0} className="border-ink/20 bg-line max-h-[70vh] space-y-2 overflow-y-auto border">
      {pages.map((p) => (
        <Page key={p.pageNumber} page={p} total={pages.length} onError={() => setError(FAILED)} />
      ))}
    </div>
  );
}

/** One page, drawn only while it is near the visible part of the box: a long contract would not fit in a phone's memory. */
function Page({ page, total, onError }: { page: PDFPageProxy; total: number; onError: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const failed = useRef(onError);
  const { width, height } = page.getViewport({ scale: 1 });

  useEffect(() => {
    const el = holder.current!;
    let clear: (() => void) | undefined;
    const draw = () => {
      const viewport = page.getViewport({ scale: renderScale({ width, height }, el.clientWidth, window.devicePixelRatio) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "block h-full w-full";
      el.replaceChildren(canvas);
      const task = page.render({ canvas, viewport });
      let dropped = false;
      task.promise.catch(() => {
        if (!dropped) failed.current();
      });
      clear = () => {
        dropped = true;
        task.cancel();
        canvas.width = 0; // Safari frees the memory only when the canvas is emptied
        canvas.remove();
        clear = undefined;
      };
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const near = entries[entries.length - 1].isIntersecting;
        if (near && !clear) draw();
        else if (!near) clear?.();
      },
      { root: el.parentElement, rootMargin: "100% 0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      clear?.();
    };
  }, [page, width, height]);

  return <div ref={holder} role="img" aria-label={`Pagina ${page.pageNumber} din ${total}`} className="bg-white" style={{ aspectRatio: `${width} / ${height}` }} />;
}

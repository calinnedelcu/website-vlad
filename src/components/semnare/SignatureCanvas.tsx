"use client";

import { useEffect, useRef } from "react";
import { countPoints, MAX_PNG_BYTES, pngBytes, type Point } from "./signature";

export { countPoints };

// Fixed backing resolution (3:1). The element scales with CSS, so pointer coordinates are mapped by the
// bounding box: sharp on high-DPI phones, independent of rotation or resize, and a small PNG.
const W = 900;
const H = 300;
const LINE = 5;

export interface SignatureValue {
  /** `data:image/png;base64,...`, null while the canvas is empty. */
  png: string | null;
  points: number;
}

/** PNG of the canvas; halved in size once if it is over the limit. */
function exportPng(canvas: HTMLCanvasElement): string {
  const full = canvas.toDataURL("image/png");
  if (pngBytes(full) <= MAX_PNG_BYTES) return full;
  const small = document.createElement("canvas");
  small.width = W / 2;
  small.height = H / 2;
  small.getContext("2d")?.drawImage(canvas, 0, 0, W / 2, H / 2);
  return small.toDataURL("image/png");
}

export function SignatureCanvas({ onChange, disabled }: { onChange: (v: SignatureValue) => void; disabled?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const active = useRef<number | null>(null);

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = LINE;
    ctx.strokeStyle = "#14130f";
  }, []);

  const at = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || active.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not capturable (pointer already gone): drawing still works while it stays over the canvas
    }
    active.current = e.pointerId;
    const p = at(e);
    strokes.current.push([p]);
    const ctx = e.currentTarget.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, LINE / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#14130f";
      ctx.fill();
    }
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (active.current !== e.pointerId) return;
    const s = strokes.current[strokes.current.length - 1];
    const prev = s[s.length - 1];
    const p = at(e);
    s.push(p);
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    onChange({ png: exportPng(e.currentTarget), points: countPoints(strokes.current) });
  };

  const clear = () => {
    const c = ref.current;
    c?.getContext("2d")?.clearRect(0, 0, W, H);
    strokes.current = [];
    active.current = null;
    onChange({ png: null, points: 0 });
  };

  return (
    <div>
      <canvas
        ref={ref}
        width={W}
        height={H}
        aria-label="Câmp pentru semnătură"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="border-line bg-paper block aspect-[3/1] w-full cursor-crosshair rounded-sm border"
        style={{ touchAction: "none" }}
      />
      <button
        type="button"
        onClick={clear}
        disabled={disabled}
        className="border-line text-ink-soft mt-2 border px-4 py-2 text-sm disabled:opacity-50"
      >
        Șterge
      </button>
    </div>
  );
}

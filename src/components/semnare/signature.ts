export interface Point {
  x: number;
  y: number;
}

/** Same limits as the Worker (`worker/src/routes/sign.ts`). */
export const MIN_POINTS = 20;
export const MAX_PNG_BYTES = 300 * 1024;

export const countPoints = (strokes: Point[][]): number => strokes.reduce((n, s) => n + s.length, 0);

/** Decoded size of a `data:image/png;base64,...` URL, from the base64 length alone. */
export function pngBytes(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

/** True when the signature may be sent: enough points and a PNG within the size limit. */
export const signatureOk = (points: number, png: string | null): boolean =>
  png !== null && points >= MIN_POINTS && pngBytes(png) <= MAX_PNG_BYTES;

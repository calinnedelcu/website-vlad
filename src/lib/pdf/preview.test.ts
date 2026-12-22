import { describe, expect, it } from "vitest";
import { MAX_CANVAS_PIXELS, renderScale } from "./preview";

const A4 = { width: 595, height: 842 };

describe("renderScale", () => {
  it("draws at the screen's pixel density", () => {
    expect(renderScale(A4, 595, 2.5)).toBeCloseTo(2.5);
    expect(renderScale(A4, 297.5, 3)).toBeCloseTo(1.5);
  });
  it("draws at least twice the shown width, so zooming in stays sharp", () => {
    expect(renderScale(A4, 595, 1)).toBeCloseTo(2);
  });
  it("draws at most three times the shown width", () => {
    expect(renderScale(A4, 595, 4)).toBeCloseTo(3);
  });
  it("keeps a very tall page within the canvas limit of iPhones", () => {
    const tall = { width: 595, height: 20_000 };
    const s = renderScale(tall, 595, 3);
    expect(tall.width * s * (tall.height * s)).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 1);
    expect(s).toBeGreaterThan(0);
  });
});

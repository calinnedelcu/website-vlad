import { describe, expect, it } from "vitest";
import { countPoints, MAX_PNG_BYTES, MIN_POINTS, pngBytes, signatureOk } from "./signature";

const p = (x: number, y: number) => ({ x, y });

describe("countPoints", () => {
  it("adds the points of every stroke", () => {
    expect(countPoints([[p(0, 0), p(1, 1)], [p(2, 2)]])).toBe(3);
    expect(countPoints([])).toBe(0);
  });

  it("a single tap is below the minimum", () => {
    expect(countPoints([[p(5, 5)]])).toBeLessThan(MIN_POINTS);
  });
});

describe("pngBytes", () => {
  it("decodes the size from the base64 length without counting padding", () => {
    expect(pngBytes("data:image/png;base64,QUJD")).toBe(3); // "ABC"
    expect(pngBytes("data:image/png;base64,QUI=")).toBe(2);
    expect(pngBytes("data:image/png;base64,QQ==")).toBe(1);
  });
});

describe("signatureOk", () => {
  const small = "data:image/png;base64," + "A".repeat(400);
  const huge = "data:image/png;base64," + "A".repeat(Math.ceil((MAX_PNG_BYTES * 4) / 3) + 8);

  it("accepts enough points and a small PNG", () => {
    expect(signatureOk(MIN_POINTS, small)).toBe(true);
  });
  it("refuses too few points, a missing PNG and an oversized PNG", () => {
    expect(signatureOk(MIN_POINTS - 1, small)).toBe(false);
    expect(signatureOk(MIN_POINTS, null)).toBe(false);
    expect(signatureOk(MIN_POINTS, huge)).toBe(false);
  });
});

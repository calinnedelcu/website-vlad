import { describe, expect, it } from "vitest";
import { fmtDateTime, fmtWhen } from "./ui";

describe("fmtWhen", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  it("says azi and ieri with the time", () => {
    expect(fmtWhen("2026-12-24T08:05:00Z", now)).toBe("azi, 10:05");
    expect(fmtWhen("2026-12-23T08:05:00Z", now)).toBe("ieri, 10:05");
  });
  it("uses the day in Bucharest, not in UTC", () => {
    expect(fmtWhen("2026-12-23T22:30:00Z", now)).toBe("azi, 00:30");
    expect(fmtWhen("2026-12-22T22:30:00Z", now)).toBe("ieri, 00:30");
  });
  it("handles the 23-hour day when the clocks change", () => {
    expect(fmtWhen("2026-03-29T09:00:00Z", new Date("2026-03-29T21:30:00Z"))).toBe("ieri, 12:00");
  });
  it("gives the full date otherwise", () => {
    const old = "2026-12-20T08:05:00Z";
    expect(fmtWhen(old, now)).toBe(fmtDateTime(old));
  });
});

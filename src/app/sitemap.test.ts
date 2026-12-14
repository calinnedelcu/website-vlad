import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const urls = async () => (await import("./sitemap")).default().map((e) => e.url);

describe("sitemap", () => {
  it("has no /confidentialitate/ without an API (the site is as before)", async () => {
    expect((await urls()).some((u) => u.includes("confidentialitate"))).toBe(false);
  });

  it("lists /confidentialitate/ when the API is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    expect((await urls()).some((u) => u.endsWith("/confidentialitate/"))).toBe(true);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const html = async () => renderToStaticMarkup(createElement((await import("./SiteFooter")).SiteFooter));

describe("SiteFooter", () => {
  it("has no privacy link without an API", async () => {
    expect(await html()).not.toContain("confidentialitate");
  });

  it("links to the privacy page when the API is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    expect(await html()).toContain("/confidentialitate");
  });
});

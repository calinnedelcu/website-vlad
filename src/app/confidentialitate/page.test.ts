import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("privacy page", () => {
  it("says which documents ask for CNP and ID and which for the birthdate", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const page = (await import("./page")).default;
    const text = renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, "");
    expect(text).not.toContain("Nu cerem CNP");
    expect(text).toContain("la rezervarea de vânzare și la cea de închiriere: numele, CNP-ul, seria și numărul actului de identitate");
    expect(text).toContain("la fișa de vizionare: numele, data nașterii");
  });
});

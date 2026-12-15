import { describe, expect, it } from "vitest";
import { metadata } from "./page";

describe("signing page share card", () => {
  it("shows Semnează online with its own image when the link is sent on WhatsApp", () => {
    const og = metadata.openGraph!;
    expect(metadata.title).toBe("Semnează online");
    expect(og.title).toBe("Semnează online");
    expect(og.description).toBe("Completează datele tale, citește documentul și semnează cu degetul.");
    expect(og.images).toEqual([expect.objectContaining({ url: "/og-semneaza.jpg", width: 1200, height: 630 })]);
    expect(metadata.twitter).toMatchObject({ title: "Semnează online", images: ["/og-semneaza.jpg"] });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

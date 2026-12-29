import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SIGN_PAGES } from "@/lib/semnare-pagini";
import { generateMetadata, generateStaticParams } from "./page";

describe("per-document signing pages", () => {
  it("builds one page per document kind", async () => {
    expect(await generateStaticParams()).toEqual([{ tip: "fisa-vizionare" }, { tip: "rezervare-vanzare" }, { tip: "rezervare-inchiriere" }, { tip: "contract-inchiriere" }, { tip: "contract-proprietar" }, { tip: "contract-reprezentare" }, { tip: "oferta-cumparare" }]);
  });

  it("shows the document name on the WhatsApp card of the viewing sheet", async () => {
    const m = await generateMetadata({ params: Promise.resolve({ tip: "fisa-vizionare" }) });
    expect(m.title).toBe("Fișa de vizionare");
    expect(m.openGraph).toMatchObject({
      title: "Fișa de vizionare",
      description: "Semnează online: completează datele tale, citește documentul și semnează cu degetul.",
      url: "/semneaza/fisa-vizionare/",
      images: [expect.objectContaining({ url: "/og-semneaza-fisa-vizionare.jpg", width: 1200, height: 630 })],
    });
    expect(m.twitter).toMatchObject({ title: "Fișa de vizionare", images: ["/og-semneaza-fisa-vizionare.jpg"] });
    expect(m.robots).toEqual({ index: false, follow: false });
  });

  it.each(Object.values(SIGN_PAGES))("has a card image for $slug", ({ slug }) => {
    expect(existsSync(join(process.cwd(), "public", `og-semneaza-${slug}.jpg`))).toBe(true);
  });
});

import type { Metadata } from "next";
import { Suspense } from "react";
import { SignFlow } from "@/components/semnare/SignFlow";
import { openGraphBase } from "@/lib/metadata";

const TITLE = "Semnează online";
const DESCRIPTION = "Completează datele tale, citește documentul și semnează cu degetul.";
const IMAGE = "/og-semneaza.jpg";

/** Cardul de pe WhatsApp când Vlad trimite linkul de semnare. Imaginea o face scripts/build-og.mjs. */
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: {
    ...openGraphBase,
    url: "/semneaza/",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: IMAGE, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [IMAGE] },
};

/** Pagina de semnare: tokenul vine în `?t=`, deci se citește în browser (Suspense cerut de exportul static). */
export default function SemneazaPage() {
  return (
    <section className="bg-paper text-ink px-5 pt-28 pb-16 md:px-10">
      <div className="mx-auto w-full max-w-[44rem]">
        <Suspense fallback={<p role="status">Se încarcă documentul…</p>}>
          <SignFlow />
        </Suspense>
      </div>
    </section>
  );
}

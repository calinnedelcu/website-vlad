import type { Metadata } from "next";
import { Suspense } from "react";
import { SignFlow } from "@/components/semnare/SignFlow";
import { signCard } from "./card";

/** Old links without the document kind (`/semneaza/?t=`) land here and get the generic card. */
export const metadata: Metadata = signCard(
  "Semnează online",
  "Completează datele tale, citește documentul și semnează cu degetul.",
  "/og-semneaza.jpg",
  "/semneaza/",
);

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

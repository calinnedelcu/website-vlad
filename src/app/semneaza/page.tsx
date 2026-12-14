import type { Metadata } from "next";
import { Suspense } from "react";
import { SignFlow } from "@/components/semnare/SignFlow";

export const metadata: Metadata = {
  title: "Semnare document",
  robots: { index: false, follow: false },
};

/** Pagina de semnare: tokenul vine în `?t=`, deci se citește în browser (Suspense cerut de exportul static). */
export default function SemneazaPage() {
  return (
    <section className="bg-paper text-ink px-5 py-12 md:px-10 md:py-16">
      <div className="mx-auto w-full max-w-[44rem]">
        <Suspense fallback={<p role="status">Se încarcă documentul…</p>}>
          <SignFlow />
        </Suspense>
      </div>
    </section>
  );
}

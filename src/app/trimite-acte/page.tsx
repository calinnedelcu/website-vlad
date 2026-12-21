import type { Metadata } from "next";
import { Suspense } from "react";
import { UploadFlow } from "@/components/colectare/UploadFlow";
import { signCard } from "../semneaza/card";

export const metadata: Metadata = signCard(
  "Trimite documentele",
  "Fotografiază sau alege documentele cerute și trimite-le direct din telefon.",
  "/og-trimite-acte.jpg",
  "/trimite-acte/",
);

/** Pagina de încărcare a actelor: tokenul vine în `?t=`, deci se citește în browser (Suspense cerut de exportul static). */
export default function TrimiteActePage() {
  return (
    <section className="bg-paper text-ink px-5 pt-28 pb-16 md:px-10">
      <div className="mx-auto w-full max-w-[44rem]">
        <Suspense fallback={<p role="status">Se încarcă lista…</p>}>
          <UploadFlow />
        </Suspense>
      </div>
    </section>
  );
}

import { Suspense } from "react";
import { NewDocumentForm } from "@/components/admin/NewDocumentForm";

/** `?cerere=<id>` se citește în browser, deci Suspense (cerut de exportul static). */
export default function NewDocumentPage() {
  return (
    <Suspense fallback={<p role="status">Se încarcă…</p>}>
      <NewDocumentForm />
    </Suspense>
  );
}

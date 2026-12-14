import { Suspense } from "react";
import { DocumentDetail } from "@/components/admin/DocumentDetail";

/** `?id=` se citește în browser, deci Suspense (cerut de exportul static). */
export default function DocumentPage() {
  return (
    <Suspense fallback={<p role="status">Se încarcă…</p>}>
      <DocumentDetail />
    </Suspense>
  );
}

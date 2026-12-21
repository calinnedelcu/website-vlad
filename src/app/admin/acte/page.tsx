import { Suspense } from "react";
import { CollectionPage } from "@/components/admin/CollectionPage";

/** `?id=` se citește în browser, deci Suspense (cerut de exportul static). */
export default function ActePage() {
  return (
    <Suspense fallback={<p role="status">Se încarcă…</p>}>
      <CollectionPage />
    </Suspense>
  );
}

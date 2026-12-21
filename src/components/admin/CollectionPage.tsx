"use client";

import { useSearchParams } from "next/navigation";
import { CollectionDetail } from "./CollectionDetail";
import { NewCollectionForm } from "./NewCollectionForm";

/** `/admin/acte/` asks for papers; with `?id=` it shows one request. */
export function CollectionPage() {
  const id = useSearchParams().get("id");
  return id ? <CollectionDetail key={id} id={id} /> : <NewCollectionForm />;
}

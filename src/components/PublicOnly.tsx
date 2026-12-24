"use client";

import { usePathname } from "next/navigation";
import { hidesSiteChrome } from "./hiddenPaths";

/** Ce e pentru vizitatori și nu apare în administrare. */
export function PublicOnly({ children }: { children: React.ReactNode }) {
  return hidesSiteChrome(usePathname()) ? null : children;
}

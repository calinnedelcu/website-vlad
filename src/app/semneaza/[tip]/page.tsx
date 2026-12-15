import type { Metadata } from "next";
import { SIGN_PAGES } from "@/lib/semnare-pagini";
import { signCard } from "../card";

export { default } from "../page";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.values(SIGN_PAGES).map(({ slug }) => ({ tip: slug }));
}

/** Same signing page as /semneaza/, but the WhatsApp card names the document. */
export async function generateMetadata({ params }: { params: Promise<{ tip: string }> }): Promise<Metadata> {
  const { tip } = await params;
  const page = Object.values(SIGN_PAGES).find((p) => p.slug === tip)!;
  return signCard(
    page.title,
    "Semnează online: completează datele tale, citește documentul și semnează cu degetul.",
    `/og-semneaza-${page.slug}.jpg`,
    `/semneaza/${page.slug}/`,
  );
}

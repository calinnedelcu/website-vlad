import type { Metadata } from "next";
import { openGraphBase } from "@/lib/metadata";

/** Title, description and image for a signing page, as WhatsApp shows them. The pages stay out of search. */
export function signCard(title: string, description: string, image: string, url: string): Metadata {
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { ...openGraphBase, url, title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

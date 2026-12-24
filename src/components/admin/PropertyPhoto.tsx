import Image from "next/image";
import { getProperty } from "../../lib/properties";

export const coverOf = (slug: string | null | undefined): string | undefined => (slug ? getProperty(slug)?.media.cover : undefined);

/** The property's cover, or a plain square when it is not in the portfolio. Decorative: the title stands beside it. */
export function PropertyPhoto({ slug, className }: { slug?: string | null; className: string }) {
  const src = coverOf(slug);
  return (
    <span aria-hidden className={`bg-paper-deep relative block shrink-0 overflow-hidden ${className}`}>
      {src && <Image src={src} alt="" fill sizes="80px" className="object-cover" />}
    </span>
  );
}

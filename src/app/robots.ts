import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/**
 * Obligatoriu cu `output: "export"`. Fișierele astea se compilează în Route
 * Handlers, iar la export static Next cere să spui explicit că răspunsul nu
 * depinde de cerere — altfel build-ul se oprește cu eroare. Nu e o setare de
 * performanță, e o declarație: aici nu se citește nimic din request.
 */
export const dynamic = "force-static";

/**
 * Tot site-ul public vrem să fie găsit; ascundem doar administrarea și paginile
 * de semnare și de trimis acte (linkuri private, cu token în adresă). Rostul principal al
 * fișierului rămâne să spună unde e sitemap-ul — altfel motorul îl găsește doar
 * dacă îl ghicește sau dacă i-l dai tu de mână în Search Console.
 *
 * Pagina are și `noindex`; robots.txt singur nu ascunde o adresă care a fost
 * deja distribuită.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/semneaza/", "/trimite-acte/"] },
    sitemap: `${site.url}/sitemap.xml`,
  };
}

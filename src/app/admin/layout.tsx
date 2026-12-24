import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Administrare",
  robots: { index: false, follow: false },
};

/** Toate paginile de administrare: noindex, același login. Conținutul se încarcă în browser, după autentificare. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    // `-mt-20` ia înapoi spațiul lăsat în layout pentru antetul public, care aici nu apare.
    <section className="bg-paper text-ink -mt-20 min-h-dvh px-5 pb-28 md:px-10 md:pb-16">
      <div className="mx-auto w-full max-w-[72rem]">
        <AdminShell>{children}</AdminShell>
      </div>
    </section>
  );
}

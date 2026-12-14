import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Administrare",
  robots: { index: false, follow: false },
};

/** Toate paginile de administrare: noindex, același login. Conținutul se încarcă în browser, după autentificare. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <section className="bg-paper text-ink min-h-[70vh] px-5 pt-28 pb-16 md:px-10">
      <div className="mx-auto w-full max-w-[72rem]">
        <AdminShell>{children}</AdminShell>
      </div>
    </section>
  );
}

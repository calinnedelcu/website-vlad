import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { apiAvailable } from "@/lib/api";
import { openGraphBase } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "Confidențialitate",
  description: "Cum sunt prelucrate datele trimise prin formularul de cerere și datele din documentele semnate.",
  alternates: { canonical: "/confidentialitate/" },
  openGraph: {
    ...openGraphBase,
    url: "/confidentialitate/",
    title: "Confidențialitate",
    description: "Cum sunt prelucrate datele trimise prin formularul de cerere și datele din documentele semnate.",
  },
};

const PERIOD = "[se stabilește de agenție]";

/**
 * Nota de informare GDPR. Operatorul și contactul sunt cele din textul de
 * consimțământ al fișei de vizionare. Perioada de păstrare nu e decisă încă:
 * o stabilește agenția înainte de folosirea reală (vezi spec, „Go-live gate").
 */
export default function ConfidentialitatePage() {
  // Fără API, site-ul trebuie să fie ca pe main: pagina nu există.
  if (!apiAvailable()) notFound();
  return (
    <section className="bg-paper text-ink px-5 pt-28 pb-16 md:px-10">
      <article className="mx-auto w-full max-w-[44rem] space-y-8 leading-relaxed">
        <header>
          <h1 className="font-display text-4xl">Confidențialitate</h1>
          <p className="text-muted mt-2 text-sm">
            Cum prelucrăm datele pe care ni le trimiți prin acest site, conform Regulamentului (UE) 2016/679 (GDPR).
          </p>
        </header>

        <Section title="Cine prelucrează datele">
          <p>
            Datele sunt prelucrate de SC TRIMBITASU COMEDY ESTATE SRL (agenția), prin colaboratorul ei Vlad Nedelcu,
            agent imobiliar.
          </p>
        </Section>

        <Section title="Ce date colectăm">
          <p>
            <strong>Formularul de cerere</strong> de pe pagina unei proprietăți: ce dorești (vizionare sau rezervare),
            numele, telefonul, emailul, mesajul opțional, proprietatea aleasă, momentul acordului și adresa IP de pe care
            ai trimis cererea.
          </p>
          <p>
            <strong>Documentele semnate</strong>: la rezervarea de vânzare și la cea de închiriere: numele, CNP-ul,
            seria și numărul actului de identitate, cetățenia, domiciliul, telefonul și emailul; la fișa de vizionare:
            numele, data nașterii, telefonul, emailul și sursa de la care ai aflat de proprietate. La toate, semnătura
            desenată de tine, data și ora semnării și adresa IP.
          </p>
        </Section>

        <Section title="De ce le folosim">
          <p>
            Ca să te contactăm în legătură cu cererea ta, să stabilim vizionarea sau rezervarea și să întocmim și să
            păstrăm documentele pe care le semnezi. Acordul tău este temeiul prelucrării pentru cerere; îl bifezi înainte
            de trimitere și îl poți retrage oricând. Formularul este protejat împotriva spamului cu Cloudflare Turnstile.
          </p>
        </Section>

        <Section title="Unde sunt stocate și cui pot fi transmise">
          <p>
            Datele sunt stocate la Cloudflare, furnizorul serviciului care găzduiește cererile și documentele. Pot fi
            transmise, după caz, proprietarului proprietății pentru care ai cerut vizionarea, partenerilor și
            furnizorilor de servicii ai agenției și autorităților publice, când legea o cere.
          </p>
        </Section>

        <Section title="Cât timp le păstrăm">
          <p>{PERIOD}</p>
        </Section>

        <Section title="Drepturile tale">
          <ul className="list-disc space-y-1 pl-5">
            <li>dreptul de acces la datele tale;</li>
            <li>dreptul de rectificare a datelor inexacte sau incomplete;</li>
            <li>dreptul de ștergere a datelor;</li>
            <li>dreptul de restricționare a prelucrării;</li>
            <li>dreptul la portabilitatea datelor;</li>
            <li>dreptul de opoziție la prelucrarea pentru marketing direct;</li>
            <li>
              dreptul de a-ți retrage consimțământul oricând, fără ca prelucrarea de până atunci să devină nelegală;
            </li>
            <li>dreptul de a depune o plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP).</li>
          </ul>
        </Section>

        <Section title="Contact">
          <p>
            Pentru întrebări sau ca să-ți exerciți drepturile, scrie administratorului SC TRIMBITASU COMEDY ESTATE SRL la{" "}
            <a href="mailto:trimbitasu@gmail.com" className="link-underline">
              trimbitasu@gmail.com
            </a>{" "}
            sau sună la <a href="tel:+40730928310" className="link-underline">0730.928.310</a>.
          </p>
        </Section>
      </article>
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

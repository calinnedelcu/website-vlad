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

/**
 * Nota de informare GDPR. Operatorul și contactul sunt cele din textul de
 * consimțământ al fișei de vizionare. Păstrarea rezervărilor urmează art. 21 din
 * Legea nr. 129/2019; termenul fișelor urmează art. 2517 și 2523 din Codul civil.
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
            numele, CNP-ul, seria și numărul actului de identitate, telefonul, emailul și sursa de la care ai aflat de
            proprietate. La toate, semnătura
            desenată de tine, data și ora semnării și adresa IP.
          </p>
          <p>
            <strong>Oferta fermă de cumpărare</strong>: numele și condițiile pe care le scrii (adresa proprietății, prețul,
            modalitatea de plată, detaliile despre împrumut, termenul, bunurile incluse, mențiunile și argumentarea), plus
            semnătura, data și ora semnării și adresa IP.
          </p>
          <p>
            <strong>Contractul de închiriere</strong>: datele proprietarului și ale chiriașului sunt aceleași ca la
            rezervarea de închiriere.
          </p>
          <p>
            <strong>Contractul cu proprietarul</strong>: datele proprietarului din blocul semnatarului sunt aceleași ca la
            rezervarea de vânzare, plus fișierul contractului încărcat de agenție. Fișierul poate conține CNP-ul și datele
            actului de identitate, scrise de agenție. Îl văd doar părțile contractului și agenția. La contractul de
            reprezentare, proprietarul dă numele, CNP-ul, seria și numărul actului de identitate, cetățenia, domiciliul,
            telefonul și emailul, ca la rezervarea de vânzare, și răspunde la două întrebări de consimțământ. Agenția scrie
            în el datele imobilului (adresa, numerele de carte funciară și cadastral, descrierea, viciile cunoscute) și,
            dacă e cazul, datele celei de-a doua persoane cu care sau pentru care acționează proprietarul.
          </p>
          <p>
            <strong>Documentele trimise prin link</strong>: pozele și PDF-urile pe care le încarci la cererea agenției, de
            exemplu actul de proprietate, extrasul de carte funciară sau actul de identitate, cu datele personale din ele,
            și momentul trimiterii. Dacă le scrie agenția în cerere, păstrăm și numele și telefonul tău. Fișierele le vede
            doar agenția.
          </p>
        </Section>

        <Section title="De ce le folosim și pe ce temei">
          <p>
            Ca să te contactăm în legătură cu cererea ta, să stabilim vizionarea sau rezervarea și să întocmim și să
            păstrăm documentele pe care le semnezi. Temeiul depinde de date (art. 6 alin. (1) din GDPR):
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>cererea de pe site</strong>: acordul tău (lit. a), pe care îl bifezi înainte de trimitere și îl poți
              retrage oricând;
            </li>
            <li>
              <strong>oferta fermă de cumpărare</strong>: pașii pe care îi ceri înainte de încheierea contractului de vânzare
              (lit. b);
            </li>
            <li>
              <strong>rezervarea de vânzare</strong>: încheierea contractului (lit. b) și obligația legală a agenției de a-și
              cunoaște clienții, vânzători și cumpărători deopotrivă, din Legea nr. 129/2019 privind prevenirea spălării
              banilor (lit. c);
            </li>
            <li>
              <strong>contractul cu proprietarul</strong>: încheierea contractului (lit. b) și obligația legală din Legea
              nr. 129/2019 (lit. c), pentru că proprietarul este vânzătorul;
            </li>
            <li>
              <strong>contractul de reprezentare</strong>: încheierea contractului (lit. b); la vânzare, precum și la închiriere
              când chiria lunară este de cel puțin 10.000 de euro, și obligația legală din Legea nr. 129/2019 (lit. c).
              Prelucrarea pentru marketing și statistică și promovarea imobilului pe portaluri imobiliare
              se fac numai cu acordul tău (lit. a), pe care îl poți retrage oricând;
            </li>
            <li>
              <strong>rezervarea și contractul de închiriere</strong>: încheierea contractului (lit. b); când chiria lunară este de cel
              puțin 10.000 de euro, și obligația legală din Legea nr. 129/2019 (lit. c);
            </li>
            <li>
              <strong>documentele trimise prin link</strong>: verificarea și pregătirea tranzacției pe care ai cerut-o
              (lit. b); la vânzare, și obligația legală din Legea nr. 129/2019 (lit. c);
            </li>
            <li>
              <strong>fișa de vizionare</strong>: acordul pe care îl dai când o semnezi (lit. a), pentru scopurile scrise în
              ea.
            </li>
          </ul>
          <p>
            La rezervări, la contractul de închiriere și la fișa de vizionare, CNP-ul și actul de identitate sunt obligatorii: fără ele nu putem încheia
            documentul. CNP-ul și
            actul de identitate sunt obligatorii și la contractul de reprezentare. Formularul
            de cerere este protejat împotriva spamului cu Cloudflare Turnstile.
          </p>
        </Section>

        <Section title="Unde sunt stocate și cui pot fi transmise">
          <p>
            Datele sunt stocate la Cloudflare, furnizorul serviciului care găzduiește cererile și documentele. Pot fi
            transmise, după caz, proprietarului proprietății pentru care ai cerut vizionarea sau ai făcut o ofertă, partenerilor și
            furnizorilor de servicii ai agenției și autorităților publice, când legea o cere. La contractul de
            reprezentare, dacă ești de acord cu promovarea, unele dintre datele tale pot ajunge pe portaluri imobiliare,
            în softuri imobiliare și la persoanele interesate de imobil.
          </p>
        </Section>

        <Section title="Cât timp le păstrăm">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Rezervările și contractele de închiriere semnate</strong>: 5 ani de la data tranzacției sau de la încetarea relației cu agenția,
              cum cere art. 21 din Legea nr. 129/2019. Autoritățile pot cere prelungirea cu cel mult încă 5 ani. Apoi
              datele se șterg, dacă altă lege nu obligă la păstrarea lor.
            </li>
            <li>
              <strong>Contractele cu proprietarii</strong>: 5 ani de la încetarea contractului cu agenția, cu aceeași regulă
              din art. 21 din Legea nr. 129/2019 ca la rezervări. Contractele de reprezentare se păstrează la fel.
            </li>
            <li>
              <strong>Documentele trimise prin link</strong>: 5 ani de la data tranzacției, cu aceeași regulă ca la
              rezervări. Dacă tranzacția nu are loc, 6 luni de la trimitere.
            </li>
            <li>
              <strong>Ofertele ferme de cumpărare</strong>: 5 ani de la data tranzacției, cu aceeași regulă ca la rezervări.
              Dacă tranzacția nu are loc, 6 luni de la semnare.
            </li>
            <li>
              <strong>Fișele de vizionare</strong>: 3 ani de la vizionare, cât durează în general dreptul de a face o
              cerere în instanță. Dacă apare o neînțelegere legată de proprietatea vizionată, le păstrăm până se rezolvă.
            </li>
            <li>
              <strong>Cererile de pe site</strong> care nu devin un document semnat: 6 luni de la trimitere.
            </li>
          </ul>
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

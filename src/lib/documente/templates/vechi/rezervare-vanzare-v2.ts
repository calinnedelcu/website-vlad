import type { Template } from "../../types";

/** Read-only: the text documents signed on @2 were signed on. New documents use the current template. */

export const rezervareVanzareV2: Template = {
  kind: "rezervare_vanzare",
  version: "rezervare_vanzare@2",
  title: "CONTRACT DE REZERVARE PROPRIETATE",
  roles: ["proprietar", "client"],
  dealKeys: [
    "nrContract",
    "adresa",
    "nrCF",
    "nrCadastru",
    "dataPrezentarii",
    "pret",
    "pretLitere",
    "taxaRezervare",
    "taxaRezervareLitere",
    "restPlata",
    "restPlataLitere",
    "rezervareDela",
    "rezervarePanaLa",
    "termenSemnare",
    "termenDemersuri",
    "iban",
    "banca",
    "titularCont",
    "despagubire",
    "despagubireLitere",
    "dataPrelungire",
    "observatii",
  ],
  signerKeys: ["nume", "cnp", "actIdentitate", "cetatenie", "domiciliu", "telefon", "email"],
  blocks: [
    { t: "heading", text: "CONTRACT DE REZERVARE PROPRIETATE" },
    { t: "para", text: "Nr. {deal.nrContract} Data: {deal.rezervareDela}" },
    { t: "heading", text: "PĂRȚILE" },
    { t: "para", text: "Prezentul contract intervine între :" },
    {
      t: "signer",
      role: "proprietar",
      text: "Dl./Dna. {signer.nume}, cetățean {signer.cetatenie}, domiciliat/ă în {signer.domiciliu}, CNP {signer.cnp}, act de identitate seria și nr. {signer.actIdentitate}, în calitate de promiteNT VÂNZĂTOR denumită în cele ce urmează PROPRIETAR, convin următoarele pe de o parte,",
    },
    { t: "para", text: "si" },
    {
      t: "signer",
      role: "client",
      text: "Dl./Dna {signer.nume}, cetățean {signer.cetatenie}, domiciliat/ă în {signer.domiciliu}, CNP {signer.cnp}, act de identitate seria și nr. {signer.actIdentitate}, în calitate de promiteNT CUMPĂRĂTOR denumită în cele ce urmează CUMPĂRATOR, convin următoarele:",
    },
    { t: "heading", text: "2. OBIECTUL CONTRACTULUI" },
    { t: "para", text: "Obiectul contractului reprezinta rezervarea proprietatii detaliată la punctul 2.3 din acest contract." },
    { t: "heading", text: "2.2 Obligațiile CUMPĂRĂTORULUI." },
    {
      t: "para",
      text: "a) CUMPĂRĂTORUL se obligă ca până cel târziu la data de {deal.termenSemnare}, să se prezinte la ora și biroul notarial indicat, pentru semnarea promisiunii de vânzare sau a contractului de vânzare între părți.",
    },
    {
      t: "para",
      text: "b) CUMPĂRĂTORUL se obligă să plătească pentru imobilul ce face obiectul prezentului contract, o suma totală de {deal.pret} ({deal.pretLitere}) Euro, în monedă RON/EURO/USD, după cum urmează:",
    },
    {
      t: "para",
      text: "{deal.taxaRezervare} ({deal.taxaRezervareLitere}) EURO la data semnării, ca taxă de rezervare a proprietății, sumă ce se va scădea din prețul total al proprietății sus-menționate, prin plată în numerar PROPRIETARULUI, sau prin virament bancar în contul {deal.iban}, deschis la {deal.banca}, pe numele {deal.titularCont},",
    },
    {
      t: "para",
      text: "{deal.restPlata} ({deal.restPlataLitere}) EURO parte din surse proprii, parte din accesarea unui credit imobiliar, prin virament bancar în contul {deal.iban}, deschis la {deal.banca}, pe numele {deal.titularCont} la data semnării contractului de vânzare la notariat .",
    },
    {
      t: "para",
      text: "c) CUMPĂRĂTORUL se obligă ca până cel târziu la data de {deal.termenDemersuri}, să facă toate demersurile necesare ce țin de implicarea sa, pentru semnarea contractului de vânzare.",
    },
    { t: "heading", text: "2.3 Proprietatea prezentată, care face obiectul prezentului Contract :" },
    { t: "para", text: "DATA PREZENTĂRII: {deal.dataPrezentarii}." },
    { t: "para", text: "Adresa: Strada {deal.adresa}." },
    { t: "para", text: "Nr. CF {deal.nrCF}. Nr. Cadastru {deal.nrCadastru}." },
    { t: "para", text: "Preț prezentare: {deal.pret} ({deal.pretLitere}) Euro" },
    { t: "para", text: "Semnătură promitent cumpărător" },
    { t: "heading", text: "3. OBLIGAȚIILE VÂNZĂTORULUI:" },
    {
      t: "para",
      text: "3.1 VÂNZĂTORUL se obliga sa nu încheie cu vreun alt potențial cumpărător o Promisiune de Vânzare-Cumpărare / Contract de vânzare, cat timp este in vigoare prezentul contract..",
    },
    {
      t: "para",
      text: "3.2 VÂNZĂTORUL se obligă să pună la dispozitie CUMPĂRĂTORULUI toate actele necesare pentru stabilirea semnării Promisiunii de Vânzare-Cumpărare sau a Contractului de Vanzare și pentru verificarea documentelor de catre biroul notarial care va perfecta contractul final.",
    },
    { t: "heading", text: "4. CLAUZELE CONTRACTULUI:" },
    {
      t: "para",
      text: "Prin prezentul Contract, CUMPĂRĂTORUL își manifestă dorința fermă și irevocabilă de achiziție a imobilului menționat mai sus. În acest sens, CUMPĂRĂTORUL solicită REZERVAREA imobilului pentru o perioada începând cu azi {deal.rezervareDela}, data semnării prezentului Contract și până la data de {deal.rezervarePanaLa}.",
    },
    {
      t: "para",
      text: "Valoarea REZERVĂRII este de {deal.taxaRezervare} ({deal.taxaRezervareLitere}) EURO, prin plată numerar sau prin virament bancar în contul IBAN nr {deal.iban}, deschis la banca {deal.banca}, pe numele {deal.titularCont}.",
    },
    {
      t: "para",
      text: "Prezentul contract ține loc de chitanță liberatorie pentru suma de bani lăsată cu titlu de taxă de rezervare (în cazul plății în numerar)",
    },
    {
      t: "para",
      text: "Prețul este ferm și nediscutabil, valoarea de tranzacționare fiind suma totală de plată pe care cumpărătorul se obligă să o plătească, anume suma de {deal.pret} ({deal.pretLitere}) Euro.",
    },
    {
      t: "para",
      text: "În situația în care, pana la data de {deal.rezervarePanaLa}, între PROPRIETAR și CUMPĂRĂTOR se va încheia o promisiune de Vânzare / Contract de vânzare ce va prevede transferul dreptului de proprietate asupra imobilului menționat mai sus, obligațiile din prezentul contract se vor considera îndeplinite.",
    },
    {
      t: "para",
      text: "Până la data de {deal.termenDemersuri}, Agenția Imobiliară va face toate demersurile necesare pentru semnarea Contractului de Vânzare, între CUMPĂRĂTOR și VÂNZĂTOR. De îndată ce toate documentele necesare semnării Promnisiunii de Vânzare-Cumpărare / Contractului de Vânzare în formă autentică, vor fi pregătite pentru semnare, Agenția Imobiliară va notifica CUMPĂRĂTORUL ȘI VÂNZĂTORUL pentru a se prezenta la Notariat în vederea semnării acestora, după caz.",
    },
    { t: "para", text: "Notificarea se va face cu cel putin 24 de ore înainte de termenul de semnare și se va comunica VÂNZĂTORULUI astfel:" },
    {
      t: "signer",
      role: "proprietar",
      text: [
        "-prin telefon, la numărul : {signer.telefon},",
        "-prin email la adresa: {signer.email},",
        "sau",
        "-în scris, la adresa poștală : {signer.domiciliu},",
      ].join("\n"),
    },
    { t: "para", text: "Notificarea se va face cu cel puțin 24 de ore înainte de termenul de semnare si se va comunica CUMPĂRĂTORULUI astfel :" },
    {
      t: "signer",
      role: "client",
      text: [
        "-prin telefon, la numărul : {signer.telefon},",
        "-prin email la adresa: {signer.email},",
        "sau",
        "-în scris, la adresa poștală : {signer.domiciliu},",
      ].join("\n"),
    },
    {
      t: "para",
      text: "Dacă în urma notificărilor trimise, CUMPĂRĂTORUL nu se va prezenta la semnarea Promisiunii de Vânzare-Cumpărare sau a Contractului de Vânzare în formă autentică până cel târziu la data de {deal.termenSemnare}, prezentul Contract se va desființa în mod direct, CUMPĂRĂTORUL urmând a pierde suma de {deal.taxaRezervare} ({deal.taxaRezervareLitere}) EURO, plătită cu titlu de REZERVARE prin prezentul Contract.",
    },
    { t: "para", text: "CUMPĂRĂTORUL declară ca înțelege și acceptă prezenta clauză." },
    {
      t: "para",
      text: "Dacă CUMPĂRĂTORUL se răzgândește cu privire la achiziția imobilului ce face obiectul prezentului contract, acesta va pierde suma de {deal.taxaRezervare} ({deal.taxaRezervareLitere}) EURO, plătită cu titlu de REZERVARE.",
    },
    {
      t: "para",
      text: "Dacă VÂNZĂTORUL se răzgândește cu privire la vânzarea imobilului ce face obiectul prezentului contract, acesta și își încalcă obligațiile asumate prin prezentul contract și fie prezintă imobilul altor Potențiali cumpărători, fie acceptă o altă ofertă de alți Potențiali Cumpărători, atunci se obligă să despăgubească CUMPĂRATORUL cu suma de {deal.despagubire} ({deal.despagubireLitere}) EURO, cu titlul de daune interese, de asemenea va restitui integral și suma de {deal.taxaRezervare} ({deal.taxaRezervareLitere}) EURO, achitată de către CUMPĂRĂTOR cu titlu de REZERVARE.",
    },
    {
      t: "para",
      text: "Totodata, la data de {deal.dataPrelungire}, CUMPĂRĂTORUL are opțiunea de a solicita prelungirea prezentului Contract, iar PROPRIETARUL va accepta un alt termen, echivalent cu precedentul, necesar pregătirii documentelor necesare semnării Promisiunii de Vânzare-Cumpărare sau a Contractului de Vânzare în forma autentică, nefiind nevoie de nici o alta taxă suplimentară, ci doar încheierea unui Act Adițional la prezentul Contract între PROPRIETAR și CUMPĂRĂTOR.",
    },
    {
      t: "para",
      text: "De asemenea, PROPRIETARUL, poate cere prelungirea prezentului Contract, iar CUMPĂRĂTORUL va accepta un alt termen, echivalent cu precedentul, în cazul în care, situația o va impune.",
    },
    { t: "para", text: "Încetarea prezentului Contract nu va produce efecte cu privire la obligațiile deja scadente între părți." },
    { t: "heading", text: "5. DISPOZITII FINALE" },
    {
      t: "para",
      text: "5.1 Prezentul contract se încheie în conformitate cu normele legale în vigoare și are temei art. 969 Codul Civil conform căruia ´Convențiile legal făcute au putere de lege între părțile contractante’’.",
    },
    {
      t: "para",
      text: "5.2 Orice derogare, modificare a prezentului contract sau a clauzelor stipulate în prezentul contract, va trebui să facă obiectul unui acord scris ( Anexă la contract ) între cele doua părți contractante.",
    },
    {
      t: "para",
      text: "5.3 Orice litigii apărute privind prezentul contract vor fi soluționate pe cale amiabilă sau de instanțele judecătorești competente. Ambele parți sunt de acord ca pentru soluționarea eventualelor litigii apărute singurele instanțe competente sunt cele de pe raza localității unde are sediul Agenția Imobiliară.",
    },
    { t: "para", text: "5.4 Prezentul contract a fost semnat în două exemplare, cate unul pentru fiecare parte." },
    { t: "heading", text: "6. OBSERVATII" },
    { t: "para", text: "{deal.observatii}" },
    {
      t: "para",
      text: "REZENTUL CONTRACT CONTINE 3(TREI) PAGINI, A FOST REDACTAT, SEMNAT ÎN 2 (DOUĂ) EXEMPLARE, CÂTE UNUL PENTRU FIECARE PARTE, ASTĂZI {deal.rezervareDela}.",
    },
  ],
};

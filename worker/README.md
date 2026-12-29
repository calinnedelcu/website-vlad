# Worker `vlad-semnare`: runbook de lansare

API-ul din spatele adminului, al formularului de cerere și al semnării pe telefon. Cloudflare Workers + D1 (`vlad-semnare`) + R2 (`vlad-semnare-files`) + Turnstile. Totul pe planul Free.

Comenzile `npx wrangler ...` se rulează în `worker/`, în PowerShell. Valorile pe care le știi doar tu sunt între `<...>`.

## 1. Cont Cloudflare

1. Cont Cloudflare pe planul Free (nu trebuie domeniul mutat în Cloudflare).
2. R2 cere card pe fișă, chiar și pe Free. Se taxează doar peste cota gratuită, care la volumul lui Vlad nu se atinge. Dashboard → R2 Object Storage → Purchase R2 / adaugă cardul.
3. Turnstile: Dashboard → Turnstile → Add widget. Hostnames: `vlad-nedelcu.ro` și `localhost`. Mod Managed. Copiază **Site Key** (public, merge în variabila de repo) și **Secret Key** (merge în pasul 3). Nu le pune în repo.

## 2. Resurse

```powershell
cd D:\Claude\website-vlad
npm ci
cd worker
npm ci
npx wrangler login
npx wrangler d1 create vlad-semnare
```

Primul `npm ci` (în rădăcină) e necesar: Worker-ul împachetează `../src/lib/documente` și își ia `zod` de la rădăcină. Dacă Wrangler întreabă dacă adaugă binding-ul în configurație, răspunde `no`: e deja în `wrangler.toml`.

Comanda afișează un `database_id`. Pune-l în `worker/wrangler.toml`, în locul `00000000-0000-0000-0000-000000000000`. Nu e secret: se comite normal, printr-un PR.

```powershell
npx wrangler r2 bucket create vlad-semnare-files
npx wrangler d1 migrations apply vlad-semnare --remote
```

Migrarea cere confirmare (`y`).

## 3. Secrete

Trei secrete, setate cu `wrangler secret put`. Nu intră niciodată în repo. Valorile trec doar prin clipboard, nu prin fișiere sau istoricul shell-ului.

**PEPPER** (32 de octeți aleatori, hex):

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Set-Clipboard (-join ($b | ForEach-Object { $_.ToString('x2') }))
npx wrangler secret put PEPPER      # lipește (Ctrl+V) la prompt
```

Nu-l regenera după lansare: toate linkurile și sesiunile existente se invalidează.

**ADMIN_PASSWORD_SHA256** (hash-ul unei parole de 32 de caractere):

```powershell
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
$pw = [Convert]::ToBase64String($b).Replace('+','-').Replace('/','_')
Set-Clipboard $pw        # lipește parola în managerul de parole al lui Vlad, acum
Read-Host "Parola e salvată? Enter"
Set-Clipboard (-join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($pw)) | ForEach-Object { $_.ToString('x2') }))
npx wrangler secret put ADMIN_PASSWORD_SHA256      # lipește hash-ul
Remove-Variable pw; Set-Clipboard $null
```

Parola ajunge la Vlad doar prin managerul de parole (intrare partajată sau transfer din manager), niciodată pe WhatsApp, SMS sau e-mail. Dezactivează istoricul clipboardului (Win+V) dacă e pornit, sau șterge-l după.

**TURNSTILE_SECRET**: Secret Key din pasul 1. Copiază-o direct din dashboard (butonul de copiere), nu o scrie în nicio comandă (ar ajunge în istoricul PowerShell). Apoi doar:

```powershell
npx wrangler secret put TURNSTILE_SECRET      # lipește (Ctrl+V) la prompt
Set-Clipboard $null
```

La prima rulare Wrangler întreabă dacă creează Worker-ul `vlad-semnare` pentru secrete: răspunde `y`. Verificare: `npx wrangler secret list` trebuie să arate cele trei nume.

**Rotirea parolei de admin**: repetă blocul ADMIN_PASSWORD_SHA256 cu parolă nouă, apoi închide sesiunile deschise (altfel rămân valabile până la 30 de zile). Comanda deconectează pe toată lumea, inclusiv pe Vlad:

```powershell
npx wrangler d1 execute vlad-semnare --remote --command "DELETE FROM sessions"
```

## 4. Deploy

```powershell
npm run deploy
```

La prima rulare Wrangler cere să înregistrezi un subdomeniu `workers.dev`. Rezultatul: `https://vlad-semnare.<SUBDOMENIU>.workers.dev` = `<WORKERS_DEV_URL>`. Verifică în browser: deschide `<WORKERS_DEV_URL>/` și vezi `{"error":"not_found","mesaj":"Resursa nu există."}` (404 JSON, e normal).

Apoi, în GitHub, repo `calinnedelcu/website-vlad` → Settings → Secrets and variables → Actions → **Variables** → New repository variable:

- `NEXT_PUBLIC_API_URL` = `<WORKERS_DEV_URL>` (fără slash la final)
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key din Turnstile

Variabilele se citesc la build, deci reface publicarea: Actions → „Deploy pe GitHub Pages" → Run workflow (branch `main`). Rulează și sincronizarea portofoliului, e normal. `main` trebuie să conțină deja PR-ul `feat/admin-semnare` (cu `database_id` completat).

## 5. Verificări înainte de lansare

Cu date false, pe telefon real (Android și iPhone):

1. Dintr-o pagină de proprietate de pe telefon, trimite o cerere de vizionare. Apare în `/admin/`.
2. Din admin, creează o fișă de vizionare și o rezervare de vânzare.
3. Deschide linkurile (toate semnătarele, inclusiv proprietarul la rezervare) pe telefon și semnează cu degetul.
4. Descarcă PDF-ul din ambele linkuri de semnare.
5. Creează un document de test, anulează-l, apoi șterge-l. Deschide linkul vechi: mesaj clar, nu pagină goală.
6. Apasă „Export" în admin și deschide ZIP-ul (JSON, PDF-uri, imagini de semnătură).
7. CPU (limita Free: 10 ms). Într-un terminal pornește `npx wrangler tail vlad-semnare --format json`, apoi: un `POST /sign/<token>` cu semnătură de ~250 KB și un `GET /sign/<token>/document` rece (primul după pauză) pentru un document cu două semnături. În evenimentele JSON caută `cpuTime`; dacă n-o găsești, vezi Dashboard → Workers & Pages → vlad-semnare → Metrics (CPU time). Dacă vreunul depășește 10 ms, oprește lansarea și deschide un bug.
8. Șterge din admin toate documentele și cererile de test.

## 6. Poarta de lansare (go-live gate)

Folosirea reală începe abia după ce agenția aprobă cele trei texte (fișa de vizionare, rezervarea de vânzare, rezervarea de închiriere) și stabilește perioada de păstrare. Apoi:

- perioada se scrie în `src/app/confidentialitate/page.tsx` (constanta `PERIOD`, acum `[se stabilește de agenție]`);
- dacă textele se schimbă, versiunea nouă a șablonului devine `@1`; tot ce s-a creat înainte e date de test și se șterge.

De lămurit cu Vlad și agenția:

1. Perioada de păstrare a datelor.
2. Pagina de confidențialitate: destinatari, scop și temei legal pentru documentele semnate.
3. Fișa de vizionare (art. 5) spune încă „perioadă nelimitată": trebuie aliniată cu perioada aleasă.
4. „art. 969 Codul Civil" (ambele rezervări) e din vechiul cod; în cel nou e art. 1270.
5. „RON/EURO/USD": trebuie ales unul singur.
6. Greșelile copiate întocmai de pe hârtie: „promiteNT", „Promnisiunii", „REZENTUL", „3(TREI) PAGINI". Se corectează sau rămân identice cu hârtia.
7. „cetățean român/" din original a devenit câmpul „cetățenie".
8. Antetul agenției e „S.C. TRIMBITASU COMEDY ESTATE S.R.L." și „J40\22328\2022", exact ca pe documentele pe hârtie. Confirmă că așa e corect.

## 7. Backup

- **D1 Time Travel**: orice moment din ultimele 7 zile (Free).

  **ATENȚIE: restaurarea înlocuiește TOATĂ baza de date.** Se pierd toate cererile, documentele și semnăturile făcute după momentul ales, iar sesiunile revin și ele (login-ul se poate pierde). Imaginile de semnătură din R2 făcute după acel moment rămân în bucket fără rând în D1 (orfane); Time Travel nu atinge R2. Folosește-l doar la o stricăciune reală, după un Export.

  1. Salvează bookmark-ul de acum, ca să poți reveni: `npx wrangler d1 time-travel info vlad-semnare` (fără `--timestamp` arată starea curentă). Notează-l.
  2. Verifică momentul țintă: `npx wrangler d1 time-travel info vlad-semnare --timestamp "<MOMENT_RFC3339>"` (de ex. `2026-12-14T10:00:00Z`).
  3. Restaurează: `npx wrangler d1 time-travel restore vlad-semnare --timestamp "<MOMENT_RFC3339>"` (sau `--bookmark <BOOKMARK>`). Comanda arată bookmark-ul și cere confirmare (`OK to proceed (y/N)`, implicit `N`); verificat în codul Wrangler 4.173.1, nu rulat.
  4. Dacă a fost greșit, revino cu `npx wrangler d1 time-travel restore vlad-semnare --bookmark <BOOKMARK_DIN_PASUL_1>`.
- **Ștergerea nu ajunge în copii**: un document șters din admin dispare din D1 și R2, dar rămâne în ZIP-urile de export făcute înainte și în D1 Time Travel (până la 7 zile).
- **Export lunar**: Vlad apasă „Export" în `/admin/` o dată pe lună și păstrează ZIP-ul (`export-AAAA-LL-ZZ.zip`) undeva controlat de el, nu în repo. E singurul backup dincolo de cele 7 zile și singurul care acoperă R2.
- Opțional, doar baza de date, ca pereche de fișiere (un export într-un singur fișier nu se poate reimporta așa cum e, vezi secțiunea 9): `npx wrangler d1 export vlad-semnare --remote --no-data --output <FIȘIER>-schema.sql` și `npx wrangler d1 export vlad-semnare --remote --no-schema --output <FIȘIER>-date.sql`. Conțin date personale: nu le lăsa în repo.

## 8. Oprire și rollback

- **Oprește funcțiile din site**: șterge variabilele `NEXT_PUBLIC_API_URL` și `NEXT_PUBLIC_TURNSTILE_SITE_KEY` din GitHub (Variables), apoi rulează din nou „Deploy pe GitHub Pages". Fără `NEXT_PUBLIC_API_URL`, site-ul arată ca înainte: fără buton de cerere, `/admin/` zice „indisponibil". Linkurile de semnare deja trimise nu mai merg din site, dar datele rămân în D1.
- **Rollback Worker**: `npx wrangler rollback` (alegi versiunea din listă) sau `npx wrangler rollback <VERSION_ID> --message "motiv"`. Nu schimbă schema D1. După rollback, verifică că `npx wrangler secret list` arată cele trei nume.

## 9. Lansarea contractului proprietar (după merge)

Migrarea `0002_contract_proprietar.sql` schimbă schema pe baza live, deci în ordinea asta:

Rulează pașii 1 și 2 unul după altul, fără ca cineva să semneze sau să creeze documente între ei, altfel numerele de la pasul 1 nu mai corespund backupului.

1. **Numără rândurile (doar citire)**: `npx wrangler d1 execute vlad-semnare --remote --command "SELECT 'documents', count(*) FROM documents UNION ALL SELECT 'signers', count(*) FROM signers UNION ALL SELECT 'events', count(*) FROM events"`. Notează cele trei numere.
2. **Backup**, ca pereche de fișiere: schema `npx wrangler d1 export vlad-semnare --remote --no-data --output backup-<DATA>-schema.sql` și datele `npx wrangler d1 export vlad-semnare --remote --no-schema --output backup-<DATA>-date.sql`. Un export într-un singur fișier nu se poate reimporta așa cum e: creează `documents` înaintea `requests`, iar importul cade cu `no such table: main.requests` (încercat local cu Wrangler 4.173.1). Fișierele conțin date personale: păstrează-le în afara repo-ului. Primul drum de restaurare rămâne D1 Time Travel (secțiunea 7); perechea asta e al doilea, iar pasul 3 dovedește că se restaurează.
3. **Repetiție locală** cu exact fișierele de la pasul 2, înainte să atingi baza reală. Comenzile rulează din `worker/`; `--persist-to` ține copia separat de baza ta de dezvoltare.
   1. Încarcă-le într-o bază locală nouă, întâi schema, apoi datele: `npx wrangler d1 execute vlad-semnare --local --persist-to .wrangler/repetitie --file backup-<DATA>-schema.sql -y`, apoi aceeași comandă cu `backup-<DATA>-date.sql`.
   2. Aplică migrarea pe copie: `npx wrangler d1 migrations apply vlad-semnare --local --persist-to .wrangler/repetitie`. Trebuie să apară doar `0002_contract_proprietar.sql`.
   3. Numără: `npx wrangler d1 execute vlad-semnare --local --persist-to .wrangler/repetitie --command "SELECT 'documents', count(*) FROM documents UNION ALL SELECT 'signers', count(*) FROM signers UNION ALL SELECT 'events', count(*) FROM events"` dă aceleași trei numere de la pasul 1.
   4. Cheile străine: `npx wrangler d1 execute vlad-semnare --local --persist-to .wrangler/repetitie --command "PRAGMA foreign_key_check;"` nu întoarce niciun rând (`"results": []`).
   5. Continuă doar dacă 3 și 4 trec. Apoi șterge copia: `rm -rf .wrangler/repetitie`.
4. **Migrare**: `npx wrangler d1 migrations apply vlad-semnare --remote` (cere confirmare, `y`). **Dacă migrarea dă eroare, NU rula `npm run deploy`**: restaurează cu D1 Time Travel (secțiunea 7). Workerul nou citește `documents.file_key`, deci pus în funcțiune pe baza nemigrată strică toate linkurile de semnare.
5. **Deploy**: `npm run deploy`.
6. **Verificare**: `npx wrangler d1 execute vlad-semnare --remote --command "SELECT sql FROM sqlite_master WHERE name='documents'"` arată `contract_proprietar`; aceeași interogare de numărare de la pasul 1 dă aceleași trei numere notate acolo; `npx wrangler d1 execute vlad-semnare --remote --command "PRAGMA foreign_key_check;"` nu întoarce niciun rând; PDF-ul documentului deja semnat se deschide și are același hash salvat.
7. **Probă pe R2-ul real** (în Git Bash, într-un folder cu un PDF mic, `contract.pdf`):
   1. În admin, creează un contract de probă cu `contract.pdf`. Notează `<ID>` din adresa `/admin/document/?id=<ID>` și `<T>`, partea de după `?t=` din linkul proprietarului. Tokenul de admin e în browser: DevTools → Application → Local Storage → `vlad-admin-token`.
   2. Pregătește: `API=<WORKERS_DEV_URL>; TOK=<TOKEN_ADMIN>; ID=<ID>; T=<T>`, apoi un fișier de aceeași lungime cu alți octeți: `cp contract.pdf gresit.pdf && printf 'X' | dd of=gresit.pdf bs=1 seek=200 conv=notrunc` (`cmp contract.pdf gresit.pdf` trebuie să arate o diferență).
   3. Fișierul greșit: `curl -s -w '\n%{http_code}\n' -X PUT "$API/admin/documents/$ID/file" -H "Authorization: Bearer $TOK" -H "Content-Type: application/pdf" --data-binary @gresit.pdf` dă `400` cu `"error":"fisier_corupt"`. Dacă dă `500`, mesajul de eroare al R2 diferă de cel din miniflare: oprește-te, `admin-documents.ts` trebuie ajustat înainte de folosirea reală.
   4. Fișierul servit e tot cel bun: `curl -s -o primit.pdf -w '%{http_code}\n' "$API/sign/$T/file"` dă `200` și `cmp contract.pdf primit.pdf` nu afișează nimic. Dacă la creare încărcarea nu reușise, răspunsul e `404` (`fisier_lipsa`): nu există niciun obiect.
   5. Fișierul bun: aceeași comandă de la 3 cu `@contract.pdf` dă `200` și `{"ok":true}`.
   6. Șterge documentul de probă din admin („Șterge definitiv") și fișierele `gresit.pdf` și `primit.pdf`.

## 10. Lansarea contractului de închiriere (după merge)

Migrarea `0003_contract_inchiriere.sql` adaugă tipul `contract_inchiriere` în lista permisă pe `documents`. Urmează pașii 1-6 din secțiunea 9, cu trei diferențe:

- la repetiția locală trebuie să apară doar `0003_contract_inchiriere.sql`;
- după migrare, definiția tabelului `documents` arată `contract_inchiriere`;
- **dacă migrarea dă eroare, nu rula `npm run deploy`**.

Până la migrare și deploy, crearea unui contract de închiriere din admin dă eroare, iar restul merge ca înainte. De aceea, migrarea și deploy-ul Worker-ului se fac imediat după merge.

## 11. Lansarea documentelor primite (după merge)

Migrarea `0004_documente_primite.sql` creează două tabele noi, `collections` și `collection_files`, și nu atinge tabelele existente. Fă întâi backupul de la secțiunea 9, pasul 2, apoi, din `worker/`:

1. **Migrare**: `npx wrangler d1 migrations apply vlad-semnare --remote`. Trebuie să apară doar `0004_documente_primite.sql`. **Dacă dă eroare, nu rula `npm run deploy`.**
2. **Deploy**: `npm run deploy`.
3. **Probă**: în admin, la „Documente primite", creează o cerere și trimite prin link: o poză făcută pe loc cu un iPhone, una cu un Android, un PDF și un fișier de peste 10 MB. Descarcă-le și deschide-le din admin, apoi șterge cererea cu „Șterge definitiv". Dacă poza de pe iPhone e refuzată (HEIC) sau fișierul mare dă eroare, nu folosi încă funcția cu clienți: codul de încărcare din `collections.ts` trebuie ajustat.

Până la migrare și deploy, tabul „Documente primite" arată o eroare, iar restul merge ca înainte.

## 12. Lansarea contractului de reprezentare (după merge)

Migrarea `0005_contract_reprezentare.sql` adaugă tipul `contract_reprezentare` în lista permisă pe `documents`. Urmează pașii 1-6 din secțiunea 9, cu trei diferențe:

- la repetiția locală trebuie să apară doar `0005_contract_reprezentare.sql`;
- după migrare, definiția tabelului `documents` arată `contract_reprezentare`;
- **dacă migrarea dă eroare, nu rula `npm run deploy`**.

Până la migrare și deploy, crearea unui contract de reprezentare din admin dă eroare, iar restul merge ca înainte. De aceea, migrarea și deploy-ul Worker-ului se fac imediat după merge.

## 13. Lansarea ofertei ferme de cumpărare (după merge)

Migrarea `0006_oferta_cumparare.sql` adaugă tipul `oferta_cumparare` în lista permisă pe `documents`. Urmează pașii 1-6 din secțiunea 9, cu trei diferențe:

- la repetiția locală trebuie să apară doar `0006_oferta_cumparare.sql`;
- după migrare, definiția tabelului `documents` arată `oferta_cumparare`;
- **dacă migrarea dă eroare, nu rula `npm run deploy`**.

Până la migrare și deploy, crearea unei oferte din admin dă eroare, iar restul merge ca înainte. De aceea, migrarea și deploy-ul Worker-ului se fac imediat după merge.

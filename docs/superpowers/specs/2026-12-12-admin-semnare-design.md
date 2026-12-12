# Admin and phone signing for Vlad's documents

Date: 2026-12-12. Owner: Rares (manages the site). User: Vlad Nedelcu.

## Why

Today Vlad sends a form on WhatsApp, the client reads it and agrees, Vlad
copies their details into it, sends it back, and the client signs. It's slow,
and signed papers end up scattered across chats. Vlad wants one place: he
sends a link, each person fills in their own details and signs with a finger
on their phone, and the signed PDF lands in a private admin area on his site,
sorted into sales and rentals.

## Goals

- Vlad logs in to a private admin area on vlad-nedelcu.ro.
- He creates a document for a property, sends a link per signer (WhatsApp),
  and sees each document's status.
- Signers open the link on a phone, read the full text, fill their own
  fields, tick consent, sign with a finger, and submit.
- When everyone has signed, a final PDF is generated and stored; Vlad
  downloads it from the admin area.
- Three document types:
  - **Fișă de vizionare** (viewing sheet): one signer, the client.
  - **Rezervare vânzare** (sale reservation): two signers, client (buyer) and owner.
  - **Rezervare închiriere** (rental reservation): two signers, client (tenant) and owner.
- The admin lists them in three tabs: Rezervări vânzare, Rezervări
  închiriere, Fișe vizionare.

## Non-goals (v1)

- The evaluation form (Formular de evaluare) from the viewing PDF.
- Payments, reservation fees collected online.
- Qualified electronic signatures (certSIGN etc.). Finger signatures are
  simple electronic signatures; accepted trade-off, see Evidence.
- Accounts for other agents or for clients. One admin: Vlad.
- SMS or email notifications. Vlad checks status in the admin.
- Editing a document after anyone has signed it.

## Anti-goals (a failure even if it works)

- The public site breaks, slows down, or changes behavior for visitors.
- CNP or ID card data is collected or stored anywhere. Decided: no CNP, no
  ID series/number. Signers give name, date of birth, citizenship, home
  address, phone, email.
- A signed PDF or a signer's data is reachable by anyone without Vlad's login
  or that signer's own link.
- A signed document's text can change after signing.
- Secrets end up in the repo. The repo is **public**.

## Constraints

- The site is a Next.js 16 static export on GitHub Pages (`output: "export"`,
  `trailingSlash: true`, `images.unoptimized`). No server, no API routes,
  no dynamic route segments without `generateStaticParams`. It stays that way.
- Deploys happen on every push to `main` and on the daily sync cron
  (`.github/workflows/deploy.yml`). PRs are checked by `pr-check.yml`
  (map check, lint, build). Work goes branch, PR, Rares merges.
- `AGENTS.md`: this Next.js version differs from training data; read
  `node_modules/next/dist/docs/` before writing Next code.
- Exact property addresses are never published on the site
  (`src/lib/properties.ts`: `area` is an approximate landmark). The address,
  CF and cadastre numbers in a contract are typed by Vlad and live only in
  the private database.
- UI language is Romanian, matching the site's tone and design tokens
  (`src/app/globals.css`).
- Personal data falls under GDPR. The agency (SC Trimbitasu Comedy Estate
  SRL) is named as the processor in the consent text.

## Approaches considered

- **A. Own system: static site + Supabase (EU region). Chosen.** Supabase
  gives Vlad's login (Auth), a Postgres database with row-level security,
  private file storage, and Edge Functions for the few things that need a
  server. The site stays on GitHub Pages. Keeps everything inside Vlad's own
  site, no per-document cost, full control. Cost: we own the security of the
  data and the code.
- **B. E-signature service (e.g. Yousign).** Strongest audit trail and least
  code, but a monthly subscription, a third party's branding, and "inside the
  site" only through their API. Rejected for v1; can be added later if the
  agency wants stronger legal evidence.
- **C. Move the site to a server host (e.g. Vercel) and use API routes.**
  Rejected: migrates the working public site, which is the main thing not to
  break.

## Design

### Architecture

```
GitHub Pages (static)                     Supabase (EU, Frankfurt)
  /admin/...   -- supabase-js, Vlad's JWT -->  Postgres (RLS) + Storage (private)
  /semneaza/   -- fetch, signer token     -->  Edge Functions (service role)
```

- **Admin pages** talk to Supabase directly with supabase-js and Vlad's
  session. Row-level security allows everything only to the admin user.
- **Signer page** never touches tables. It calls Edge Functions with the
  link token; the functions use the service role server-side.
- The public anon key and project URL are build-time env vars
  (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) set as GitHub
  Actions secrets/vars and in a local `.env.local` (gitignored). The service
  role key exists only in Supabase's function secrets.
- Supabase schema, policies and functions live in the repo under
  `supabase/` (migrations + functions), applied with the Supabase CLI.

### Routes (static, query-string based)

Static export can't render unknown IDs as path segments, so detail views use
query strings and client-side fetching.

| Route | Who | What |
|---|---|---|
| `/admin/` | Vlad | Login form; once logged in, the three tabs with document lists |
| `/admin/nou/` | Vlad | Create a document |
| `/admin/document/?id=…` | Vlad | Detail: fields, signer status, links, PDF download, cancel |
| `/semneaza/?t=…` | Signer | Read, fill, sign |
| `/confidentialitate/` | Public | Privacy notice (required once we collect data) |

- `/admin/*` and `/semneaza/*`: `noindex`, excluded from `sitemap.ts`,
  disallowed in `robots.ts`, not linked from the public nav. They use a plain
  layout without the cinematic header/footer components.
- Admin pages render nothing sensitive at build time; all data loads after
  login.

### Data model (Postgres)

`documents`
- `id` uuid, `created_at`, `updated_at`
- `kind`: `fisa_vizionare` | `rezervare_vanzare` | `rezervare_inchiriere`
- `property_slug` (nullable; from the portfolio), `property_title`
- `deal_fields` jsonb: what Vlad fills (address, CF, cadastre, price/rent,
  deposit, reservation fee, deadlines, IBAN and bank, notification contacts
  are taken from signers, observations). Shape per kind, validated in code.
- `status`: `trimis` (links out) | `partial` (some signed) | `semnat`
  (all signed, PDF ready) | `anulat`
- `template_version` (e.g. `rezervare_vanzare@1`)
- `final_pdf_path` (Storage path), `final_pdf_sha256`
- `cancelled_at`

`signers`
- `id`, `document_id`, `role`: `client` | `proprietar`
- `token_hash` (sha256 of the link token; the raw token is never stored)
- `expires_at` (default: created + 7 days; Vlad can regenerate)
- `fields` jsonb: name, date of birth, citizenship, home address, phone, email,
  source (viewing sheet only)
- `consent_at`, `signed_at`, `signature_path` (PNG in Storage)
- `ip`, `user_agent` (captured at signing, for evidence)
- `text_sha256`: hash of the exact rendered text the signer saw

`events` (append-only audit log)
- `document_id`, `signer_id` nullable, `type` (`created`, `link_opened`,
  `signed`, `pdf_generated`, `cancelled`, `link_regenerated`, `deleted`),
  `at`, `meta` jsonb

RLS: on all three tables and the Storage bucket, `authenticated` users whose
`auth.uid()` is in a one-row `admins` table may select/insert/update; nobody
else has any access. Sign-ups are disabled in Supabase Auth; Vlad's user is
created once from the dashboard.

### Templates

- The three texts are the approved documents in Romanian, kept as code: one
  TypeScript module per kind (`src/lib/documente/…`) exporting a versioned
  template made of sections and placeholders bound to `deal_fields` and
  signer `fields`. The .docx files are the source the text is copied from;
  they are not used at runtime.
- Source texts (CNP-free, prepared 2026-12-12, pending agency approval;
  kept outside the public repo in `D:\Claude\vlad-contracte`):
  `Fisa de vizionare - fara CNP.docx`, `Contract rezervare - fara CNP.docx`,
  `Contract rezervare inchiriere - fara CNP.docx`.
- The same template renders two ways: as HTML on the signer page and in the
  admin, and as PDF in the Edge Function. A shared module guarantees both
  show the same words.
- Changing a template's wording means a new version; existing documents keep
  the version they were created with.

### Flows

**Create (Vlad).**
1. `/admin/nou/` → pick the kind.
2. Pick a property from the portfolio (search by title/neighborhood; sales
   for `rezervare_vanzare`, rentals for `rezervare_inchiriere`, any for the
   viewing sheet) or "other property" with free-text title. Price/rent is
   pre-filled from the portfolio and editable.
3. Fill the deal fields for that kind. The viewing sheet needs only the
   property address.
4. Save → one link per signer (`/semneaza/?t=<token>`), shown with a
   "Trimite pe WhatsApp" button (`wa.me/?text=` with a short Romanian message
   and the link) and a copy button.

**Sign (client or owner).**
1. Open the link → Edge Function `signer-open` checks the token (exists, not
   expired, not used, document not cancelled), logs `link_opened`, returns
   the rendered document with that signer's empty fields.
2. Fill own fields → the page re-renders the text with the values. Phone and
   email feed the contract's notification clauses.
3. Tick the consent box (GDPR text for the viewing sheet; "Am citit și sunt
   de acord cu termenii contractului" for contracts).
4. Sign on a full-width canvas with a finger (clear/redo allowed).
5. Submit → Edge Function `signer-submit` validates fields, stores the PNG,
   records `signed_at`, ip, user agent, `text_sha256`, marks the token used.
   If every signer of the document has signed, it generates the final PDF.
6. Confirmation screen. Once the document is complete, the same link shows a
   "Descarcă documentul semnat" button (valid until the link expires).

**Final PDF.** Generated in an Edge Function (pdf-lib) from the template
version, all values, and each signature image. Embedded font with full
Romanian diacritics (ș ț ă î â). Agency header and logo as in the paper
documents. A last section, "Evidența semnării", lists per signer: name, role,
date and time (Europe/Bucharest), phone, IP, and the document's SHA-256 and
ID. Stored in a private bucket; downloaded through short-lived signed URLs.

**Admin list.** Tabs Rezervări vânzare / Rezervări închiriere / Fișe
vizionare. Rows: property, client name, created date, status badge
("Așteaptă clientul", "Așteaptă proprietarul", "Semnat", "Anulat"). Search by
name or property. Detail page: all fields, per-signer status and link
(regenerate if expired), PDF download, cancel (only while not fully signed),
delete (GDPR erasure: removes rows and files, keeps an `events` entry
without personal data).

### Signing order, hashes and links

- **Parallel signing.** Client and owner can sign in any order. Each signer
  sees the full document with Vlad's deal fields and their own fields filled;
  the other party's identity block shows "Se completează de PROPRIETAR" /
  "de CLIENT". The terms (everything Vlad filled) are frozen when the
  document is created and cannot be edited afterwards.
- **`text_sha256` per signer** = sha256 of the rendered text that signer saw:
  template version + deal fields + their own fields, other party's block as
  the placeholder text above. This proves which terms they agreed to.
- **Document hash** (`final_pdf_sha256`'s companion, `document_sha256`) =
  sha256 of the final rendered text with every field filled, computed before
  the PDF is built and printed in the evidence section. The PDF file hash is
  stored separately and is not printed in the PDF.
- **Copies.** Both parties get the complete signed document, as on paper
  (contract clause 5.4: one copy for each party). So either signer's link can
  download the full final PDF.
- **Token states:** `unused` → `signed` → expired. A signed token can no
  longer submit, but keeps serving the final PDF download until it expires.
  No re-signing: if a signer made a mistake, Vlad cancels the document and
  creates a new one.

### Evidence

A finger signature is a simple electronic signature: valid, weaker than a
handwritten or qualified one in a dispute. To compensate: per-signer one-time
links, timestamp, IP and user agent, the hash of the exact text signed, an
append-only event log, and the evidence section in the PDF. Accepted by Rares
and Vlad on 2026-12-12; the agency should know.

### Security

- Link tokens: 32 random bytes, base64url, stored only as sha256, single use
  for signing, expire after 7 days.
- Edge Functions: CORS limited to `https://vlad-nedelcu.ro` and
  `http://localhost:3000`; reject payloads over a small size limit; basic
  rate limit per token and IP.
- Storage bucket private; no public URLs anywhere.
- Admin session via Supabase Auth (email + password). Password reset by
  email to Vlad's address.
- Input validation on both sides (zod or equivalent) for every field.

### GDPR

- New page `/confidentialitate/` describing what is collected, why, for how
  long, and who to contact (agency details from the consent text).
- The consent text in the viewing sheet still says storage is "nelimitată";
  the agency must set a period. The system supports deletion per document.
- Consent checkbox is required before signing and is recorded (`consent_at`).

### Testing and rollout

- Unit tests (Vitest): template rendering for each kind and version (every
  placeholder bound, no leftovers), field validation, token hashing/expiry.
- Integration: Supabase local stack (CLI + Docker) to test RLS (anon sees
  nothing, admin sees all) and the two Edge Functions end to end, including
  PDF generation with diacritics.
- `pr-check.yml` gains `npm test`. Build must pass with the Supabase env vars
  absent (admin shows "not configured"), so forks/PR checks don't need secrets.
- Manual check on a phone (Android and iPhone) before go-live: open link,
  sign, PDF looks right.
- Rollout: ship the admin unlinked; Vlad tests with fake data; delete test
  data; then real use.
- **Go-live gate:** real use starts only after the agency approves the three
  texts and sets the data retention period. Building can proceed before that
  with the current texts; the approved wording becomes template version 1 at
  go-live, and anything created before is test data and gets deleted.
- Retention in v1: manual delete per document. Automatic expiry is added
  only if the agency's retention rule needs it.

## Decided by Rares (this conversation)

- Admin system built as approach A (own system), site stays on GitHub Pages.
- No CNP or ID data in any document.
- The owner signs reservation contracts through their own link too.
- Viewing sheet without the evaluation form.
- Work goes branch → PR → checks → Rares merges; quick local preview for
  visual changes, nothing left running.

## My calls (correct any)

- Supabase as the backend, EU region.
- Vlad fills all deal fields before sending; signers fill only their own
  identity and contact fields.
- Links expire after 7 days and can be regenerated.
- No notifications in v1.
- Signers can download the final PDF from their link until it expires.
- Templates as versioned code, not runtime .docx.
- Parallel signing with per-signer and whole-document hashes (see Signing
  order); both parties can download the complete signed PDF.
- No re-signing; mistakes mean cancel and recreate.
- Go-live waits for the agency's approval of the texts and retention period.

## Left to the builder

- Component structure, styling within the site's design tokens, the
  signature-canvas implementation (library or own), zod vs equivalent,
  rate-limit mechanics, exact table/column names and migration layout.

# Admin and phone signing for Vlad's documents

Date: 2026-12-12. Owner: Rares (manages the site). User: Vlad Nedelcu.

## Why

Today Vlad sends a form on WhatsApp, the client reads it and agrees, Vlad
copies their details into it, sends it back, and the client signs. It's slow,
and signed papers end up scattered across chats. Vlad wants one place: each
person fills in their own details and signs with a finger on their phone, and
the signed documents land in a private admin area on his site, sorted into
sales and rentals. Clients should also be able to start from a property page
on the site.

## Goals

- Vlad logs in to a private admin area on vlad-nedelcu.ro.
- Two ways to start:
  - **Vlad starts it:** he creates a document and sends each signer a link.
  - **The client starts it:** on a property page, the client asks for a
    viewing or a reservation and leaves their details. The request appears in
    the admin; Vlad turns it into a document with the client's details
    already filled in, adds the terms, and sends the links.
- Signers open their link on a phone, read the full text, fill or check their
  own fields, tick consent, sign with a finger, and submit.
- When everyone has signed, the signed PDF is available to Vlad in the admin
  and to each signer from their link.
- Three document types:
  - **Fișă de vizionare** (viewing sheet): one signer, the client.
  - **Rezervare vânzare** (sale reservation): client (buyer) and owner.
  - **Rezervare închiriere** (rental reservation): client (tenant) and owner.
- Admin tabs: Cereri (requests), Rezervări vânzare, Rezervări închiriere,
  Fișe vizionare.

## Non-goals (v1)

- The evaluation form (Formular de evaluare) from the viewing PDF.
- Payments; reservation fees collected online.
- Qualified electronic signatures. Finger signatures are simple electronic
  signatures; accepted trade-off, see Evidence.
- Accounts for other agents or for clients. One admin: Vlad.
- More than one client or one owner per document. Co-owners, couples or a
  company owner are handled as separate documents for now.
- SMS or email notifications. Vlad checks the admin.
- Editing a document after it was sent.
- Moving the domain's DNS. It stays at Hostico, untouched.

## Anti-goals (a failure even if it works)

- The public site breaks, slows down, or changes for visitors, apart from the
  new request button on available properties.
- CNP or ID card data is collected or stored anywhere. Decided: no CNP, no
  ID series/number. Signers give name, date of birth, citizenship, home
  address, phone, email.
- A signer's data or a signed document is reachable without Vlad's login or
  that document's own signer link.
- The exact address of a property becomes public, including through the
  request form.
- A signed document's text can change after signing.
- Secrets end up in the repo. The repo is **public**.
- Anything costs money. The target is €0 a month (a card is on file only
  because R2 requires one).

## Constraints

- The site is a Next.js 16 static export on GitHub Pages (`output: "export"`,
  `trailingSlash: true`, `images.unoptimized`). No server, no API routes, no
  dynamic route segments without `generateStaticParams`. It stays that way.
- Deploys happen on every push to `main` and on the daily sync cron
  (`.github/workflows/deploy.yml`). PRs are checked by `pr-check.yml`
  (map check, lint, build). Work goes branch → PR → Rares merges.
- `AGENTS.md`: this Next.js version differs from training data; read
  `node_modules/next/dist/docs/` before writing Next code.
- Exact property addresses are never published
  (`src/lib/properties.ts`: `area` is an approximate landmark).
- **Cloudflare free plan limits** (checked 2026-12-12, re-check at build time):
  Workers Free has **10 ms CPU per request** (network and database waits don't
  count) and 100,000 requests/day; D1 Free has 500 MB per database and 7 days
  of point-in-time restore (Time Travel); R2 needs a payment method on file
  and bills only past its free allowance.
- UI language is Romanian, in the site's design tokens (`src/app/globals.css`).
- Personal data falls under GDPR; the agency (SC Trimbitasu Comedy Estate
  SRL) is named in the consent text.

## Approaches considered

- **A. Static site + Cloudflare Workers, D1, R2, Turnstile. Chosen.** €0 at
  Vlad's volume, never pauses, built-in 7-day database restore, and the site
  already uses Cloudflare Web Analytics. Cost: the 10 ms CPU limit shapes the
  design (PDFs are built in the browser), and we own security.
- **B. Static site + Supabase.** Ready-made auth, Postgres with row-level
  security, storage. Rejected: the free plan pauses after a week of low
  activity and has no backups; Pro is $25/month.
- **C. Move the site to Vercel.** Rejected: Hobby is non-commercial only (Pro
  $20/month), still needs a database provider, and migrates the working site.
- **D. E-signature service (e.g. Yousign).** Rejected: subscription, third-party
  branding, not "inside the site".

## Design

### Architecture

```
GitHub Pages (static, vlad-nedelcu.ro)        Cloudflare (workers.dev)
  /proprietati/<slug>/  request form   --->     Worker "semnare" (one API)
  /admin/...            Bearer session --->       ├─ D1  (data, audit log)
  /semneaza/?t=...      link token     --->       └─ R2  (signature images)
```

- Every page stays on vlad-nedelcu.ro. The browser calls the Worker in the
  background; visitors never see the `workers.dev` address.
- The Worker is the only thing that touches D1 and R2. No direct database
  access from browsers, so no row-level security is needed: every endpoint
  checks either Vlad's session or a signer token.
- The Worker URL is a build-time env var (`NEXT_PUBLIC_API_URL`), set as a
  GitHub Actions variable and in a gitignored `.env.local`. Turnstile's site
  key is public (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`). Secrets (Turnstile secret,
  admin password hash, token pepper) are Worker secrets set with `wrangler
  secret put`, never in the repo.
- Worker code, `wrangler.toml` and D1 migrations live in the repo under
  `worker/`. Deployed by Rares with `wrangler deploy` (documented runbook in
  `worker/README.md`); no Cloudflare token in GitHub for v1.
- `deploy.yml`'s build step gets `NEXT_PUBLIC_API_URL` and
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` from repository variables (`vars.*`); this
  is the only change to the deploy workflow.
- With the API URL unset, the site builds and runs exactly as today: the
  request button and admin show "indisponibil". PR checks need no secrets.

### Staying under 10 ms CPU

- Each request does small work only: validate JSON, hash a token (SHA-256),
  read/write D1, put/get one R2 object, verify Turnstile (a network call).
- **PDFs are built in the browser**, not in the Worker: the admin page and the
  signer's download button fetch the document data and signature images and
  render the PDF client-side (pdf-lib + embedded font with full Romanian
  diacritics). The rendering is deterministic from stored data, so the same
  document always produces the same text. The server keeps the source of
  truth: field values, signature images, timestamps and hashes.
- Admin password check uses SHA-256 of a long random password (≥ 24 random
  characters, kept in a password manager), not a slow hash like bcrypt or
  PBKDF2 that would exceed 10 ms. Login attempts are rate-limited.
- Hashes of rendered text are computed in the browser *and* recomputed in the
  Worker only over the small canonical text (a few KB), which is cheap.

### Routes on the site

Static export can't render unknown IDs as path segments, so detail views use
query strings and client-side fetching.

| Route | Who | What |
|---|---|---|
| `/proprietati/<slug>/` | Public | New "Rezervă / Programează vizionare" button on available properties, opening the request form |
| `/admin/` | Vlad | Login; then the four tabs |
| `/admin/nou/` | Vlad | Create a document (optionally `?cerere=<id>` to start from a request) |
| `/admin/document/?id=…` | Vlad | Detail: fields, signer status, links, PDF download, cancel, delete |
| `/semneaza/?t=…` | Signer | Read, fill/check, sign, later download |
| `/confidentialitate/` | Public | Privacy notice |

`/admin/*` and `/semneaza/*`: `noindex`, excluded from `sitemap.ts`,
disallowed in `robots.ts`, not in the public nav, plain layout without the
cinematic components. Nothing sensitive is rendered at build time.

### Request form (public)

- Shown only on properties with status `disponibil` (not `rezervat`,
  `vandut`, `inchiriat`).
- Fields: what they want (viewing or reservation), full name, phone, email,
  optional message, consent checkbox ("Sunt de acord să fiu contactat și cu
  prelucrarea datelor conform paginii de confidențialitate"), Turnstile.
- Sends `property_slug` and title; the Worker re-checks nothing about the
  property beyond storing the slug. No address is shown or sent.
- After sending: "Mulțumim, Vlad vă contactează în curând" plus the existing
  WhatsApp button.
- Abuse: Turnstile verification, a hidden honeypot field, and a limit of a few
  requests per IP per hour.

### Data model (D1, SQLite)

`requests`
- `id`, `created_at`, `property_slug`, `property_title`, `kind`
  (`vizionare` | `rezervare`), `name`, `phone`, `email`, `message`,
  `consent_at`, `ip`, `status` (`nou` | `preluat` | `respins`),
  `document_id` (set when Vlad creates a document from it)

`documents`
- `id`, `created_at`, `kind`: `fisa_vizionare` | `rezervare_vanzare` |
  `rezervare_inchiriere`, `request_id` nullable
- `property_slug` nullable, `property_title`
- `deal_fields` JSON: what Vlad fills (exact address, CF, cadastre,
  price/rent, deposit, reservation fee, deadlines, IBAN and bank,
  observations). Shape per kind, validated in code. Frozen once saved.
- `status`: `trimis` | `partial` | `semnat` | `anulat`
- `template_version` (e.g. `rezervare_vanzare@1`)
- `document_sha256` (set when the last signer signs), `cancelled_at`

`signers`
- `id`, `document_id`, `role`: `client` | `proprietar`
- `token_hash` (SHA-256 of token + pepper; the raw token is never stored)
- `expires_at` (created + 7 days; Vlad can regenerate)
- `fields` JSON: name, date of birth, citizenship, home address, phone,
  email, source (viewing sheet only). Pre-filled from the request when there
  is one; the signer can correct them.
- `consent_at`, `signed_at`, `signature_key` (R2 object, PNG), `ip`,
  `user_agent`, `text_sha256`

`sessions`: `token_hash`, `created_at`, `expires_at` (30 days).

`events` (append-only): `document_id` or `request_id`, `signer_id`, `type`
(`request_received`, `created`, `link_opened`, `signed`, `cancelled`,
`link_regenerated`, `deleted`), `at`, `meta` JSON.

### Templates

- The three approved Romanian texts live as code, one module per kind under
  `src/lib/documente/`, each a versioned template of sections and
  placeholders bound to `deal_fields` and signer `fields`.
- Source texts (CNP-free, prepared 2026-12-12, pending agency approval; kept
  outside the public repo in `D:\Claude\vlad-contracte`):
  `Fisa de vizionare - fara CNP.docx`, `Contract rezervare - fara CNP.docx`,
  `Contract rezervare inchiriere - fara CNP.docx`.
- One shared renderer produces the canonical text (for hashing), the HTML (for
  reading on screen) and the PDF (pdf-lib), so all three always agree. The
  Worker imports the same canonical-text function for hashing.
- New wording means a new version; existing documents keep theirs.

### Flows

**Request (client).** Property page → button → form → Worker stores the
request (`nou`) → thank-you screen.

**Create (Vlad).**
1. From Cereri, open a request → "Creează document" (client fields
   pre-filled), or `/admin/nou/` from scratch.
2. Pick the kind. Pick the property from the portfolio (searchable; sales for
   sale reservations, rentals for rental reservations, any for viewing
   sheets) or "altă proprietate" with a free-text title. Price/rent is
   pre-filled from the portfolio and editable.
3. Fill the deal fields; the viewing sheet needs only the exact address.
4. Save → one link per signer (`/semneaza/?t=<token>`), each with a "Trimite
   pe WhatsApp" button (`wa.me/<phone>?text=` with a short Romanian message;
   phone pre-filled when known) and a copy button. The request becomes
   `preluat`.

**Sign (client or owner).**
1. Open the link → `GET /sign/:token` checks the token (exists, not expired,
   document not cancelled), logs `link_opened`, returns the template version,
   deal fields, this signer's fields, and whether the document is complete.
2. The page renders the full text. The signer fills or checks their fields;
   the text updates live. Phone and email feed the contract's notification
   clauses.
3. Consent checkbox (GDPR text for the viewing sheet; "Am citit și sunt de
   acord cu termenii" for contracts).
4. Signature on a full-width canvas (clear/redo).
5. Submit → `POST /sign/:token` with fields, consent and the PNG. The Worker
   validates, stores the PNG in R2, recomputes `text_sha256` from the
   canonical text, records `signed_at`, ip, user agent, and marks the token
   signed. If all signers are done, it computes `document_sha256` and sets
   `semnat`.
6. Confirmation. When the document is complete, the same link shows
   "Descarcă documentul semnat" until the link expires.

**Admin list.** Four tabs. Cereri: date, property, name, phone, kind, status.
Documents: property, client name, created, status badge ("Așteaptă
clientul", "Așteaptă proprietarul", "Semnat", "Anulat"). Search by name or
property. Detail: all fields, per-signer status and link (regenerate if
expired), PDF download, cancel (only while not fully signed), delete (GDPR
erasure: removes rows and R2 objects, keeps an `events` entry without
personal data). Requests can be marked `respins` and deleted.

### Signing order, hashes and links

- **Parallel signing.** Client and owner sign in any order. Each sees the
  full document with the deal fields and their own fields; the other
  party's identity block shows "Se completează de PROPRIETAR" / "de CLIENT".
- **`text_sha256` per signer** = SHA-256 of the canonical text that signer
  saw (template version, deal fields, own fields, the other block as the
  placeholder text).
- **`document_sha256`** = SHA-256 of the canonical text with every field
  filled, computed when the last signer signs and printed in the PDF's
  evidence section.
- **Copies.** Both parties get the complete signed document, as on paper
  (contract clause 5.4), so either signer's link can download it.
- **Token states:** unused → signed → expired. A signed token can't submit
  again but serves the download until it expires. No re-signing; mistakes
  mean Vlad cancels and recreates.

### Evidence

A finger signature is a simple electronic signature: valid, weaker than a
handwritten or qualified one in a dispute. To compensate: one link per
signer, timestamp, IP and user agent, the hash of the exact text signed, an
append-only event log, and a last PDF section, "Evidența semnării", listing
per signer: name, role, date and time (Europe/Bucharest), phone, IP, plus
the document's ID and `document_sha256`. Accepted by Rares and Vlad on
2026-12-12; the agency should know.

### Security

- Tokens (signer links and sessions): 32 random bytes, base64url, stored only
  as SHA-256 with a server-side pepper.
- Admin login: one password, ≥ 24 random characters, its SHA-256 stored as a
  Worker secret, constant-time compare; 5 failed attempts per IP per 15
  minutes locks that IP for an hour. Session token sent as
  `Authorization: Bearer` (no cookies, because the API is cross-site), kept in
  `localStorage`, 30-day expiry, logout deletes it server-side.
- CORS: only `https://vlad-nedelcu.ro` and `http://localhost:3000`.
- Body size limits (signature PNG ≤ 300 KB, JSON ≤ 32 KB); strict field
  validation on both sides (zod or equivalent).
- R2 bucket private; images served only through authenticated Worker
  endpoints.
- Rate limits are kept in D1 (counts per IP per window); no paid features.

### GDPR

- New `/confidentialitate/` page: what is collected (request form and
  documents), why, how long, and who to contact (agency details from the
  consent text).
- The viewing sheet's consent text still says storage is "nelimitată"; the
  agency must set a period.
- Consent is required and recorded on the request form and before signing.
- Delete per request and per document in the admin.

### Backups

- D1 Time Travel: any point in the last 7 days can be restored.
- Admin "Export" button: downloads a ZIP of all documents (data JSON +
  rendered PDFs + signature images), built in the browser. Vlad runs it
  monthly and keeps it privately. No automatic off-site backup in v1.

### Testing and rollout

- Unit tests (Vitest): template rendering for each kind (every placeholder
  bound, no leftovers, diacritics), canonical-text hashing (browser and Worker
  give the same hash), field validation, token hashing and expiry.
- Worker tests with Wrangler's local mode (Miniflare) and local D1/R2:
  request flow, sign flow end to end, auth required on every admin endpoint,
  expired/cancelled/used tokens refused, rate limits. CPU time checked against
  the 10 ms budget.
- `pr-check.yml` gains `npm test` (site and worker). The site must build with
  the API env var unset.
- Manual check on a phone (Android and iPhone): request, sign, download PDF.
- Rollout: ship the admin and request button behind the API URL being set;
  Vlad tests with fake data; delete test data; go live.
- **Go-live gate:** real use starts only after the agency approves the three
  texts and sets the retention period. The approved wording becomes template
  version 1; anything created earlier is test data and gets deleted.

## Decided by Rares (this conversation)

- Own system; the site stays on GitHub Pages.
- Backend: Cloudflare (free), not Supabase or Vercel.
- No CNP or ID data in any document.
- The owner signs reservation contracts through their own link too.
- One client and one owner per document for now.
- Both entry points: Vlad sends the link, or the client starts from the
  property page and Vlad completes it.
- Viewing sheet without the evaluation form.
- Work goes branch → PR → checks → Rares merges; quick local preview for
  visual changes, nothing left running.

## My calls (correct any)

- Vlad fills all deal fields; signers fill only their own identity and
  contact fields.
- Links expire after 7 days and can be regenerated.
- No notifications in v1.
- PDFs rendered in the browser from stored data (Worker CPU limit).
- Single long random admin password instead of a slow-hashed one.
- Worker on `workers.dev`, deployed manually by Rares.
- Parallel signing; both parties can download the complete signed PDF.
- No re-signing; mistakes mean cancel and recreate.
- Monthly manual export as the only backup beyond D1's 7 days.
- Go-live waits for the agency's approval of the texts and retention period.

## Left to the builder

Component structure, styling within the site's tokens, the signature-canvas
implementation, validation library, exact table/column names, migration
layout, rate-limit mechanics, PDF typography within the agency header/footer
look of the paper documents.

# Admin and phone signing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vlad gets a private admin on vlad-nedelcu.ro where viewing sheets and sale/rental reservations are created, sent as per-signer links, signed with a finger on a phone, and downloaded as PDFs; clients can also request a viewing or reservation from a property page.

**Architecture:** The Next.js static export on GitHub Pages gains client-side pages (`/admin/*`, `/semneaza/`, `/confidentialitate/`) and a request form on property pages. They call one Cloudflare Worker (`worker/`, on `workers.dev`) that owns D1 (data) and R2 (signature PNGs). Templates and the canonical text used for hashing live in `src/lib/documente/` and are shared by site and Worker; PDFs are rendered in the browser.

**Tech Stack:** Next.js 16 (static export), React 19, TypeScript, Tailwind v4, Cloudflare Workers + D1 + R2 + Turnstile, Wrangler, Vitest (+ `@cloudflare/vitest-pool-workers` for the Worker), zod, pdf-lib + @pdf-lib/fontkit, fflate. Install current versions and record them; check each library's docs at install time.

**Spec:** `docs/superpowers/specs/2026-12-12-admin-semnare-design.md`

## Global Constraints

- Site stays `output: "export"` on GitHub Pages; no API routes, no server components that read requests. Read `node_modules/next/dist/docs/` before writing Next code (`AGENTS.md`).
- With `NEXT_PUBLIC_API_URL` unset the site must build and behave exactly as today (request button and admin show "indisponibil").
- No CNP, no ID series/number anywhere: signer fields are name, date of birth, citizenship, home address, phone, email (+ source on the viewing sheet).
- Exact property address never appears on public pages or in public requests.
- Workers Free: 10 ms CPU per request, 100,000 requests/day. No PDF work in the Worker; no slow password hashing.
- Repo is public: no secrets in git. Worker secrets via `wrangler secret put`; site gets only `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (repo variables).
- CORS origins: exactly `https://vlad-nedelcu.ro` and `http://localhost:3000`.
- Tokens: 32 random bytes, base64url; stored only as SHA-256(token + pepper). Signer links expire 7 days after creation/regeneration; sessions 30 days.
- Limits: signature PNG ≤ 300 KB; JSON body ≤ 32 KB; login: 5 failures per IP per 15 min → IP locked 1 hour; requests form: 5 per IP per hour.
- All UI copy in Romanian, in the site's tokens (`src/app/globals.css`); timestamps shown in `Europe/Bucharest`.
- All text is normalized to NFC and Romanian cedilla letters (ş ţ Ş Ţ) are converted to comma-below (ș ț Ș Ț) before storing and hashing.
- Commits: author Tudoran Rares `<267998460+Kapi-5678@users.noreply.github.com>`, no AI attribution. One branch `feat/admin-semnare` off `main`, PR at the end; `pr-check.yml` must be green.

## Review Focus

- **Double tap on "Semnează"** (two POSTs for one token, in parallel): exactly one succeeds, one `signed_at`, the other gets 409. Test in Task 6.
- **Cedilla vs comma-below diacritics** (names typed on older Android keyboards): stored, hashed and rendered identically whichever variant was typed; hash in browser equals hash in Worker. Tests in Task 1 and Task 6.
- **Empty or near-empty signature** (submit without drawing, or one tap): the client sends the number of drawn points with the PNG; both the page and the Worker refuse `points < 20` (decoding the PNG would not fit in 10 ms CPU). Tests in Task 6 and Task 8.
- **Link opened after cancel, after expiry, after the document is complete**: clear Romanian message for each, never a blank page or raw error. Tests in Task 6, UI states in Task 8.
- **Site build with no API env vars** (PR checks, forks): build passes, property pages unchanged except no request button, `/admin/` shows "indisponibil". Test in Task 10.

---

### Task 1: Templates and canonical text

**Files:**
- Create: `src/lib/documente/types.ts`, `src/lib/documente/text.ts`, `src/lib/documente/canonical.ts`, `src/lib/documente/templates/fisa-vizionare.ts`, `src/lib/documente/templates/rezervare-vanzare.ts`, `src/lib/documente/templates/rezervare-inchiriere.ts`, `src/lib/documente/index.ts`
- Create: `vitest.config.ts`; Modify: `package.json` (devDeps `vitest`; script `"test": "vitest run"`)
- Test: `src/lib/documente/canonical.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type DocKind = "fisa_vizionare" | "rezervare_vanzare" | "rezervare_inchiriere"`
  - `type SignerRole = "client" | "proprietar"`
  - `interface SignerFields { nume: string; dataNasterii: string /* YYYY-MM-DD */; cetatenie: string; domiciliu: string; telefon: string; email: string; sursa?: string }` (viewing sheet uses `nume, dataNasterii, telefon, email, sursa` only)
  - `type DealFields = Record<string, string>` with keys per kind listed in each template's `dealKeys`
  - `interface Template { kind: DocKind; version: string /* "rezervare_vanzare@1" */; title: string; roles: SignerRole[]; dealKeys: string[]; signerKeys: (keyof SignerFields)[]; blocks: Block[] }`
  - `type Block = { t: "heading" | "para"; text: string } | { t: "signer"; role: SignerRole; text: string }` where `text` contains placeholders `{deal.<key>}` and `{signer.<key>}`
  - `interface DocData { template: Template; deal: DealFields; signers: Partial<Record<SignerRole, SignerFields>> }`
- Produces (`text.ts`): `normalizeText(s: string): string` (NFC + cedilla→comma-below + trim)
- Produces (`canonical.ts`):
  - `renderBlocks(d: DocData, viewer?: SignerRole): { t: Block["t"]; text: string }[]` — fills placeholders; a signer block whose role is not `viewer` and has no fields renders `Se completează de PROPRIETAR` / `Se completează de CLIENT`
  - `canonicalText(d: DocData, viewer?: SignerRole): string` — `template.version + "\n" + blocks joined by "\n"`
  - `sha256Hex(s: string): Promise<string>` (WebCrypto; works in browser, Node 22 and Workers)
- Produces (`index.ts`): `templates: Record<DocKind, Template>`, `getTemplate(kind: DocKind): Template`

- [ ] **Step 1: Write failing tests** in `canonical.test.ts`:
  - `"every placeholder is bound when all fields are filled"`: for each kind, fill every `dealKeys` and `signerKeys` with `"X"`, assert `canonicalText(...)` contains no `"{"`.
  - `"other party block shows placeholder"`: rezervare_vanzare with only client fields, `canonicalText(d, "client")` contains `"Se completează de PROPRIETAR"`.
  - `"cedilla and comma-below hash the same"`: `nume: "Ştefan Ţurcanu"` vs `"Ștefan Țurcanu"` (after `normalizeText`) give equal `sha256Hex(canonicalText(...))`.
  - `"no CNP or ID wording"`: for each template, joined block text matches none of `/CNP|seria|C\.?I\./i`.
  - `"version prefix"`: `canonicalText` starts with `"rezervare_inchiriere@1\n"` for the rental template.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** types, `normalizeText`, `renderBlocks`, `canonicalText`, `sha256Hex`, and the three templates. Template text is copied word for word from the approved sources in `D:\Claude\vlad-contracte\` (`Fisa de vizionare - fara CNP.docx`, `Contract rezervare - fara CNP.docx`, `Contract rezervare inchiriere - fara CNP.docx`; read with `pandoc -t plain`), every `[ ____ ]` mapped to a named `{deal.*}` or `{signer.*}` placeholder. Deal keys for the reservations: `nrContract, adresa, nrCF, nrCadastru, dataPrezentarii, pret` (sale) / `chirie, garantie, durataLuni, dataIncepere` (rental), `taxaRezervare, rezervareDela, rezervarePanaLa, termenSemnare, termenDemersuri, iban, banca, titularCont, despagubire, dataPrelungire, observatii`. The viewing sheet's only deal key is `adresa`. The evaluation page is not included.
- [ ] **Step 4: Run** `npm test` — Expected: PASS. Also `npx tsc --noEmit` and `npm run lint` clean.
- [ ] **Step 5: Commit** `git commit -m "Șabloanele documentelor și textul canonic pentru hash"`

### Task 2: Field validation

**Files:**
- Create: `src/lib/documente/schema.ts`; Modify: `package.json` (dep `zod`)
- Test: `src/lib/documente/schema.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces: `signerFieldsSchema(kind: DocKind)`, `dealFieldsSchema(kind: DocKind)`, `requestInputSchema` (fields: `kind: "vizionare" | "rezervare"`, `propertySlug`, `propertyTitle`, `nume`, `telefon`, `email`, `mesaj?` ≤ 1000 chars, `consent: true`, `turnstileToken`, `website` honeypot must be empty). All string fields pass through `normalizeText`.
- Rules: phone `^\+?[0-9 ]{9,15}$`; email RFC-lite; `dataNasterii` valid date, age 18–110 at today; `nume` 3–120 chars; other text ≤ 300 chars; `iban` `^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$` after removing spaces.

- [ ] **Step 1: Failing tests:** valid client passes; age 17 rejected; `"RO49 AAAA 1B31 0075 9384 0000"` accepted and stored without spaces; honeypot filled → rejected; `consent: false` → rejected; `"Ştefan"` parses to `"Ștefan"`.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement** the schemas.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `"Validarea câmpurilor pentru cereri și documente"`

### Task 3: Worker scaffold, schema, crypto, CORS, rate limits

**Files:**
- Create: `worker/package.json`, `worker/wrangler.toml`, `worker/tsconfig.json`, `worker/vitest.config.ts`, `worker/migrations/0001_init.sql`, `worker/src/index.ts`, `worker/src/http.ts`, `worker/src/crypto.ts`, `worker/src/ratelimit.ts`, `worker/test/env.d.ts`
- Test: `worker/test/base.test.ts`

**Interfaces:**
- `wrangler.toml`: name `vlad-semnare`, D1 binding `DB` (database `vlad-semnare`), R2 binding `FILES` (bucket `vlad-semnare-files`), `compatibility_date` = install date, vars `ALLOWED_ORIGINS = "https://vlad-nedelcu.ro,http://localhost:3000"`. Secrets (not in file): `PEPPER`, `ADMIN_PASSWORD_SHA256`, `TURNSTILE_SECRET`.
- Migration tables exactly as the spec's Data model (`requests`, `documents`, `signers`, `sessions`, `events`) plus `rate_limits(key TEXT, window_start INTEGER, count INTEGER, PRIMARY KEY(key, window_start))`. Timestamps are ISO strings in UTC. `signers.token_hash` UNIQUE; `signers.state` TEXT `unused|signed`.
- `crypto.ts`: `newToken(): string`, `hashToken(token: string, pepper: string): Promise<string>`, `timingSafeEqualHex(a: string, b: string): boolean`
- `http.ts`: `json(data, status?)`, `error(status, code: string, mesaj: string)`, `withCors(req, res, env)`, `readJson<T>(req, maxBytes)`; error body shape `{ error: code, mesaj }`.
- `ratelimit.ts`: `hit(env, key: string, windowSec: number, max: number): Promise<boolean>` (true = allowed)
- `index.ts`: router on `URL.pathname`; OPTIONS preflight; unknown route → 404 `not_found`.
- Shared code is imported from `../../src/lib/documente/*` (relative), bundled by Wrangler.

- [ ] **Step 1: Failing tests:** OPTIONS from `https://vlad-nedelcu.ro` returns that origin in `Access-Control-Allow-Origin`; from `https://evil.example` returns no ACAO; `hashToken` is stable and differs by pepper; `hit` allows 5 then refuses the 6th in the same window; body over limit → 413.
- [ ] **Step 2: Run** `cd worker && npx vitest run` — FAIL.
- [ ] **Step 3: Implement**; apply migration in tests via the pool's D1 migration helper.
- [ ] **Step 4: Run** — PASS; `npx wrangler deploy --dry-run` succeeds.
- [ ] **Step 5: Commit** `"Worker: schelet, schemă D1, tokenuri, CORS, limite"`

### Task 4: Public request endpoint

**Files:** Create `worker/src/routes/requests.ts`, `worker/src/turnstile.ts`; Test `worker/test/requests.test.ts`

**Interfaces:**
- `POST /requests` body = `requestInputSchema` input → 201 `{ ok: true }`. Stores `requests` row (`status: "nou"`, `consent_at` = now, `ip` from `CF-Connecting-IP`), event `request_received`.
- `verifyTurnstile(token, ip, secret): Promise<boolean>` → POST `https://challenges.cloudflare.com/turnstile/v0/siteverify`.

- [ ] **Step 1: Failing tests** (Turnstile test secret `1x0000000000000000000000000000000AA` always passes, `2x0000000000000000000000000000000AA` always fails): valid → 201 and one row; failing Turnstile → 403 `turnstile`; honeypot filled → 400; 6th request from same IP within the hour → 429 `prea_multe`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Worker: cereri de vizionare și rezervare"`

### Task 5: Admin auth and admin endpoints

**Files:** Create `worker/src/auth.ts`, `worker/src/routes/admin.ts`; Test `worker/test/admin.test.ts`

**Interfaces:**
- `POST /admin/login {password}` → 200 `{ token, expiresAt }`; compare `sha256Hex(password)` to `ADMIN_PASSWORD_SHA256` with `timingSafeEqualHex`; lockout per Global Constraints → 429.
- `POST /admin/logout` → 204 (deletes session).
- `requireAdmin(req, env): Promise<Response | null>` — `Authorization: Bearer <token>`; 401 `neautentificat` otherwise.
- `GET /admin/requests` → `{ requests: RequestRow[] }` newest first; `PATCH /admin/requests/:id {status}`; `DELETE /admin/requests/:id`.
- `POST /admin/documents { kind, requestId?, propertySlug?, propertyTitle, deal, prefill?: Partial<Record<SignerRole, SignerFields>> }` → 201 `{ id, links: { role, token, expiresAt }[] }` (raw tokens returned only here and on regenerate). Validates `deal` with `dealFieldsSchema(kind)`; creates one signer per `template.roles`; marks the request `preluat`.
- `GET /admin/documents?kind=` → `{ documents: DocSummary[] }` with `status`, client name, created, signer states.
- `GET /admin/documents/:id` → `DocDetail` (document row, signers without token hashes, events).
- `POST /admin/documents/:id/cancel` (409 if `semnat`), `POST /admin/documents/:id/signers/:role/regenerate` → new token, new `expires_at`, event `link_regenerated` (409 if that signer signed), `DELETE /admin/documents/:id` (deletes rows + R2 objects, writes `deleted` event with no personal data).
- `GET /admin/files/:key` → signature PNG (admin only).
- Types `RequestRow`, `DocSummary`, `DocDetail` exported from `src/lib/documente/api-types.ts` (create) for the site.

- [ ] **Step 1: Failing tests:** every `/admin/*` route without token → 401; wrong password ×5 → 6th is 429 even with the right password; login then create rezervare_vanzare → 2 links, 2 signer rows with `state: "unused"`; create from a request → request status `preluat`, client `fields` pre-filled; cancel a `semnat` doc → 409; delete removes signer rows and R2 objects and leaves one `deleted` event whose `meta` has no `nume`/`telefon`/`email`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Worker: autentificare și administrarea documentelor"`

### Task 6: Signer endpoints

**Files:** Create `worker/src/routes/sign.ts`; Test `worker/test/sign.test.ts`

**Interfaces:**
- `GET /sign/:token` → `{ role, kind, templateVersion, deal, fields, otherSigned: boolean, complete: boolean, signed: boolean }`; logs `link_opened`. Errors: unknown → 404 `link_invalid`; expired → 410 `link_expirat`; cancelled → 410 `document_anulat`.
- `POST /sign/:token` body `{ fields: SignerFields, consent: true, signaturePng: string /* base64 */, points: number, textSha256: string }`:
  - refuse `points < 20` → 400 `semnatura_goala`; PNG > 300 KB → 413.
  - recompute `canonicalText({template, deal, signers: {[role]: fields}}, role)` → SHA-256; mismatch with `textSha256` → 409 `text_diferit`.
  - atomic claim: `UPDATE signers SET state='signed', ... WHERE id=? AND state='unused'`; 0 rows → 409 `deja_semnat` (this is the double-tap guard; write R2 only after the claim succeeds).
  - store PNG at `sig/<documentId>/<role>.png`; set `signed_at, ip, user_agent, consent_at, text_sha256, fields`.
  - if all signers signed: `document_sha256 = sha256Hex(canonicalText(full doc))`, status `semnat`; else status `partial`.
- `GET /sign/:token/document` (only when `complete`, until expiry) → `{ kind, templateVersion, deal, signers: { role, fields, signedAt, ip, telefon }[], documentSha256, signatures: Record<SignerRole, string /* base64 PNG */> }`.

- [ ] **Step 1: Failing tests:** happy path client then owner → doc `semnat`, `document_sha256` set; two parallel POSTs for one token → exactly one 201 and one 409 `deja_semnat`, one R2 object; expired token → 410 `link_expirat`; cancelled → 410 `document_anulat`; `points: 3` → 400 `semnatura_goala`; client sends `textSha256` computed with `"Ştefan"` and fields `"Ştefan"` → accepted (Worker normalizes before hashing); `/document` before complete → 409 `incomplet`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. Check `wrangler dev` logs CPU time < 10 ms for the POST with a 250 KB PNG.
- [ ] **Step 5: Commit** `"Worker: semnarea pe link"`

### Task 7: Site API client and PDF renderer

**Files:**
- Create: `src/lib/api.ts`, `src/lib/pdf/render.ts`, `src/lib/pdf/layout.ts`, `public/fonts/NotoSerif-Regular.ttf`, `public/fonts/NotoSerif-Bold.ttf` (OFL; add `public/fonts/OFL.txt`)
- Modify: `package.json` (deps `pdf-lib`, `@pdf-lib/fontkit`)
- Test: `src/lib/pdf/layout.test.ts`

**Interfaces:**
- `api.ts`: `apiUrl: string | null` (from `process.env.NEXT_PUBLIC_API_URL`), `apiAvailable(): boolean`, typed fetchers for every endpoint in Tasks 4–6, throwing `ApiError { status, code, mesaj }`; admin calls read the token from `localStorage["vlad-admin-token"]` and clear it on 401.
- `layout.ts`: `layoutDocument(d: DocData, evidence: Evidence, measure: (text: string, size: number, bold: boolean) => number, pageWidth: number): PageLine[][]` — pure line-breaking/pagination; `Evidence { documentId; documentSha256; signers: { role; nume; signedAt /* ISO */; telefon; ip }[] }`. Last section titled `Evidența semnării`, times formatted in `Europe/Bucharest`.
- `render.ts`: `renderPdf(d: DocData, evidence: Evidence, signatures: Partial<Record<SignerRole, Uint8Array>>): Promise<Uint8Array>` — A4, agency header text as in the paper documents (`S.C. TRIMBITASU COMEDY ESTATE S.R.L.`, sediu, J40, CUI) and footer contacts; signature images in each party's block.

- [ ] **Step 1: Failing tests** (with a fake `measure` = 0.5 × size × chars): the last page's text includes `Evidența semnării` and the `documentSha256`; a 2026-03-29 08:30Z `signedAt` prints `29.03.2026, 11:30` (EEST); no line exceeds `pageWidth`; text with `ș ț ă î â` survives unchanged.
- [ ] **Step 2: Run** `npm test` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; then a scratch script renders a full rental contract to `out-test.pdf`, open it, check diacritics and signatures, delete the script and file.
- [ ] **Step 5: Commit** `"Client API și generarea PDF în browser"`

### Task 8: Signer page `/semneaza/`

**Files:** Create `src/app/semneaza/page.tsx`, `src/components/semnare/SignFlow.tsx`, `src/components/semnare/SignatureCanvas.tsx`, `src/components/semnare/DocumentView.tsx`; Test `src/components/semnare/SignatureCanvas.test.ts` (pure point-counting helper `countPoints(strokes: Point[][]): number`)

**Interfaces:**
- Consumes: Tasks 1, 2, 7.
- Page reads `t` from the query string on the client (wrap in `Suspense`), `metadata.robots = { index: false, follow: false }`.
- States, each with Romanian copy: loading; `link_invalid` ("Linkul nu e valid. Cere-i lui Vlad unul nou."); `link_expirat`; `document_anulat`; form; submitting; signed-waiting ("Mulțumim! Documentul e complet după ce semnează și cealaltă parte."); complete with "Descarcă documentul semnat" (fetch `/sign/:token/document` → `renderPdf` → download); unavailable when `apiAvailable()` is false.
- Form: `DocumentView` renders `renderBlocks(d, role)` live as fields change; consent checkbox (viewing sheet: GDPR text; contracts: "Am citit și sunt de acord cu termenii"); `SignatureCanvas` full width, pointer events, "Șterge" button, exports PNG + `points`; submit disabled until fields valid, consent ticked, `points >= 20`; submit computes `textSha256` client-side with the same `canonicalText`.

- [ ] **Step 1: Failing test:** `countPoints([[a,b],[c]]) === 3`; a single tap yields < 20.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** the page and components. **Step 4: Run** `npm test`, `npm run lint`, `npm run build` — PASS.
- [ ] **Step 5: Preview check:** `wrangler dev` (local D1/R2) + `npm run dev` with `.env.local` pointing at it; create a doc through the API, open the link at 375 px width, sign with the mouse, check every state above; stop both servers.
- [ ] **Step 6: Commit** `"Pagina de semnare"`

### Task 9: Admin pages

**Files:** Create `src/app/admin/page.tsx`, `src/app/admin/nou/page.tsx`, `src/app/admin/document/page.tsx`, `src/components/admin/*` (Login, Tabs, RequestList, DocumentList, NewDocumentForm, DocumentDetail, ExportButton); Modify `package.json` (dep `fflate`); Test `src/components/admin/whatsapp.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 2, 5, 7; portfolio from `@/lib/properties` (`properties`, fields `slug, title, deal, price`).
- `whatsappLink(phone: string | undefined, text: string): string` → `https://wa.me/<digits>?text=<encoded>` or `https://wa.me/?text=…` when no phone; message `Bună ziua! Documentul pentru <proprietate> îl puteți completa și semna aici: <link>`. Link = `${site.url}/semneaza/?t=${token}`.
- `/admin/`: login form when no token; tabs `Cereri`, `Rezervări vânzare`, `Rezervări închiriere`, `Fișe vizionare`; search box filtering by client name or property; status badges `Așteaptă clientul`, `Așteaptă proprietarul`, `Semnat`, `Anulat`; logout; `Export` (fetch all docs + signatures, render PDFs, zip with fflate as `export-YYYY-MM-DD.zip` containing `data.json`, `pdf/*.pdf`, `semnaturi/*.png`).
- `/admin/nou/?cerere=<id>`: kind picker; property picker (search; sales only for sale reservation, rentals only for rental, all for viewing sheet; "Altă proprietate" free text); price/rent pre-filled from portfolio; deal fields form from `getTemplate(kind).dealKeys` with Romanian labels; on save shows each role's link with WhatsApp and copy buttons (tokens are shown only now).
- `/admin/document/?id=`: fields, per-signer state and expiry, regenerate link, PDF download (when `semnat`), cancel, delete (confirm dialog naming the document).
- All admin pages `noindex`.

- [ ] **Step 1: Failing tests:** `whatsappLink("+40 750 467 866", "a b")` → `https://wa.me/40750467866?text=a%20b`; without phone → `https://wa.me/?text=a%20b`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, lint, build — PASS.
- [ ] **Step 5: Preview check** with local Worker: login, create each kind, send-link buttons, sign both sides in two tabs, download PDF, export ZIP opens, cancel/delete work; stop servers.
- [ ] **Step 6: Commit** `"Panoul de administrare"`

### Task 10: Public pieces, SEO, CI and deploy wiring

**Files:**
- Create: `src/components/RequestForm.tsx`, `src/app/confidentialitate/page.tsx`
- Modify: `src/app/proprietati/[slug]/page.tsx` (add the button inside the existing `!sold` CTA block, only when `property.status === "disponibil"` and `apiAvailable()`), `src/components/StickyContact.tsx` (return `null` when `usePathname()` starts with `/admin` or `/semneaza`), `src/app/robots.ts` (`disallow: ["/admin/", "/semneaza/"]`), `src/components/SiteFooter.tsx` (link `Confidențialitate`), `src/app/sitemap.ts` (add `/confidentialitate/`), `.github/workflows/deploy.yml` (build step `env: NEXT_PUBLIC_API_URL: ${{ vars.NEXT_PUBLIC_API_URL }}`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY: ${{ vars.NEXT_PUBLIC_TURNSTILE_SITE_KEY }}`), `.github/workflows/pr-check.yml` (add `npm test` and `cd worker && npm ci && npx vitest run`)
- Test: `src/app/robots.test.ts`

**Interfaces:**
- `RequestForm({ slug, title })`: button `Rezervă / Programează vizionare` opens an inline form with fields from `requestInputSchema`, Turnstile widget (explicit render, script loaded only when the form opens), honeypot input `website` hidden from humans, success copy `Mulțumim, Vlad vă contactează în curând.` plus the existing WhatsApp link.
- `/confidentialitate/`: who processes (agency details from the consent text), what is collected (request form, documents), purpose, retention (text `[se stabilește de agenție]` until the agency decides; go-live gate), rights, contact.

- [ ] **Step 1: Failing test:** `robots()` disallows `/admin/` and `/semneaza/` and still points to the sitemap.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.**
- [ ] **Step 4: Verify the no-env build:** unset both vars, `npm run build`, then `grep -L "Rezervă / Programează vizionare" out/proprietati/*/index.html | wc -l` equals the number of property pages, and `out/admin/index.html` contains `indisponibil`. Then with vars set, a `disponibil` property page contains the button and a `vandut` one does not.
- [ ] **Step 5: Preview check** at 375 px and desktop: property page button and form, Turnstile test key, submit lands in admin Cereri; footer link; sticky bar absent on `/admin/` and `/semneaza/`; stop servers.
- [ ] **Step 6: Commit** `"Cererea din pagina proprietății, confidențialitate, CI"`

### Task 11: Deploy runbook and go-live

**Files:** Create `worker/README.md`

- [ ] **Step 1: Write the runbook** (Romanian): create D1 `vlad-semnare` and R2 `vlad-semnare-files` (card on file), apply migrations (`wrangler d1 migrations apply vlad-semnare --remote`), set secrets (`PEPPER` = `newToken()`, `ADMIN_PASSWORD_SHA256` from a 24+ char random password generated into Vlad's password manager, `TURNSTILE_SECRET`), create the Turnstile widget for hostname `vlad-nedelcu.ro`, `wrangler deploy`, set repo variables `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, D1 Time Travel restore command, monthly Export reminder, how to rotate the admin password.
- [ ] **Step 2: Rares deploys** following the runbook; Vlad tests with fake data on an Android and an iPhone (request, both signatures, PDF download, export).
- [ ] **Step 3: Go-live gate:** agency approves the three texts and the retention period; update templates to the approved wording as `@1` if changed, fill the retention text on `/confidentialitate/`, delete all test data from the admin.
- [ ] **Step 4: Commit** `"Ghid de lansare pentru Worker"`; open PR `feat/admin-semnare` → `main`, `pr-check` green, Rares merges.

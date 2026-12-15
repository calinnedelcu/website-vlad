# Contract proprietar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a fourth document type, an uploaded owner contract signed by the owner (link) and the agency (admin).

**Architecture:** The contract reuses the template/hash machinery: a short `contract_proprietar@1` template whose hashed text contains the PDF's SHA-256, carried in `deal` fields. The PDF goes to R2 through a dedicated streaming upload route; R2 verifies the hash. The final PDF is the original's pages followed by our rendered signature and evidence pages.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript, zod, pdf-lib, vitest; Cloudflare Worker, D1, R2, `@cloudflare/vitest-pool-workers`.

**Spec:** `docs/superpowers/specs/2026-12-15-contract-proprietar-design.md` (builds on `2026-12-12-admin-semnare-design.md`).

**Revised 2026-12-15 after PRs #41-#44.** Download at every stage is already on main (PR #42): partial download on the Worker, `Evidence.inProgress`, the red mark, `renderPdf(d, evidence, signatures, withheld)`, `toPdfInput` returning `{ data, evidence, withheld }`, `PdfSource.role`, and `Download({ token, complete })` in `SignFlow.tsx`. This plan builds only the contract on top of them. The sale reservation's signer fields are now `nume, cnp, actIdentitate, cetatenie, domiciliu, telefon, email` (PR #41), so the owner block uses CNP and ID, as the spec anticipated. The live D1 now holds documents, one of them signed with a stored hash.

## Global Constraints

- Run Node tools with `export PATH="/d/Tools/nodejs:$PATH"`. Site tests: `npm test` at the repo root. Worker tests: `npm test` in `worker/`. Both `npx tsc --noEmit` (root and `worker/`) and `npm run lint` stay clean.
- Commits: `git -c user.name="Tudoran Rares" -c user.email="267998460+Kapi-5678@users.noreply.github.com" commit ...`; no Claude attribution of any kind.
- Never push; never run anything with `--remote` or `npm run deploy`.
- Workers Free: 10 ms CPU per request. The Worker never hashes or parses the uploaded PDF.
- `0001_init.sql` is not edited. New schema goes in `worker/migrations/0002_contract_proprietar.sql`.
- Existing templates' `canonicalText` must not change by a single character (live documents carry hashes of it).
- Upload limit: 5 MB = `5 * 1024 * 1024` = 5242880 bytes.
- R2 key of the original: `contracts/<documentId>/original.pdf`.
- New error codes: `fisier_lipsa` (409), `fisier_blocat` (409), `fisier_corupt` (400), `fisier_mare` (413).
- UI text is Romanian with diacritics (ș ț ă î â). Exact strings in this plan are used verbatim. No em dashes in UI copy.

## Review Focus

- The owner opens the link before Vlad's upload finished: the page says the document is not ready, and signing is refused with `fisier_lipsa` (Tasks 4, 6).
- Vlad's upload fails mid-way and he retries the same file: the retry succeeds; a different file is refused (Task 3).
- Vlad double-taps "Semnează ca agenție": exactly one signature is stored, the second call gets `deja_semnat` (Task 4).
- The migration runs on the live database with rows in every table: every row and every link survives unchanged (Task 2).
- Vlad picks a Word file renamed to .pdf, or an encrypted PDF: a clear message before anything is created (Task 7).

---

### Task 1: Types, contract template and schemas

**Files:**
- Modify: `src/lib/documente/types.ts`, `src/lib/documente/index.ts`, `src/lib/documente/schema.ts`, `src/lib/documente/canonical.ts`, `src/lib/pdf/layout.ts`, `src/components/admin/state.ts`
- Create: `src/lib/documente/templates/contract-proprietar.ts`
- Test: `src/lib/documente/schema.test.ts`, `src/lib/documente/canonical.test.ts`

**Interfaces:**
- Produces:
  - `DocKind` gains `"contract_proprietar"`; `SignerRole` gains `"agentie"`.
  - `Template.roleKeys?: Partial<Record<SignerRole, (keyof SignerFields)[]>>`: keys for a role when they differ from `signerKeys`.
  - `signerKeysFor(t: Template, role: SignerRole): (keyof SignerFields)[]` exported from `index.ts`.
  - `signerFieldsSchema(kind: DocKind, role?: SignerRole)`: uses `signerKeysFor` when `role` is given; existing callers without `role` behave as today.
  - `dealFieldsSchema("contract_proprietar")`: strict object, `fileSha256` required `/^[0-9a-f]{64}$/`, `fileSize` required decimal string of an integer 1..5242880.
  - `contractProprietar: Template`, registered in `templates` so `getTemplate` and `templateByVersion` find it: kind `contract_proprietar`, version `contract_proprietar@1`, title `CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR`, roles `["proprietar", "agentie"]`, dealKeys `["fileSha256", "fileSize"]`, signerKeys = `rezervareVanzare.signerKeys`, roleKeys `{ agentie: ["nume"] }`.
  - In `canonical.ts`, the two role texts (`Se completează de …`, `Date completate de …`) use `ROLE_UPPER[role]`, a map exported from `types.ts`: `{ client: "CLIENT", proprietar: "PROPRIETAR", agentie: "AGENȚIE" }`. `pdf/layout.ts`'s `ROLE_LABEL` gains `agentie: "AGENȚIE"` (or reuses `ROLE_UPPER`); `admin/state.ts`'s `ROLE_LABEL` gains `agentie: "Agenție"`, `KIND_LABEL` gains `contract_proprietar: "Contract proprietar"`.

- [ ] **Step 1: Write the failing tests**

```ts
it("contract deal fields need a real hash and a size up to 5 MB", () => {
  const s = dealFieldsSchema("contract_proprietar");
  expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "5242880" }).success).toBe(true);
  expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "5242881" }).success).toBe(false);
  expect(s.safeParse({ fileSha256: "A".repeat(64), fileSize: "10" }).success).toBe(false);
  expect(s.safeParse({ fileSize: "10" }).success).toBe(false);
  expect(s.safeParse({ fileSha256: "a".repeat(64), fileSize: "0" }).success).toBe(false);
});
it("the agency signs with a name only", () => {
  expect(signerFieldsSchema("contract_proprietar", "agentie").safeParse({ nume: "Vlad Nedelcu" }).success).toBe(true);
  expect(signerFieldsSchema("contract_proprietar", "agentie").safeParse({ nume: "Vlad Nedelcu", telefon: "0712345678" }).success).toBe(false);
  expect(signerFieldsSchema("contract_proprietar", "proprietar").safeParse({ nume: "Vlad Nedelcu" }).success).toBe(false);
});
it("the contract text binds the file hash", () => {
  const d = { template: getTemplate("contract_proprietar"), deal: { fileSha256: "b".repeat(64), fileSize: "1000" }, signers: {} };
  expect(canonicalText(d)).toContain("b".repeat(64));
  expect(canonicalText(d)).toContain("Se completează de AGENȚIE");
});
it("existing templates' text is unchanged", () => {
  // Before touching canonical.ts, compute sha256(canonicalText(...)) for one fixture per existing
  // template (empty signers, and one with a signed owner) and pin the hex values here.
});
```
The last test pins hashes computed on the unmodified code first (run it once before Step 3 to capture them), so any drift in old templates fails it.

- [ ] **Step 2: Run, expect failures** `npm test -- src/lib/documente` → FAIL (unknown kind).
- [ ] **Step 3: Implement.** Template blocks, verbatim:
  - heading `CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR`
  - para `Contractul semnat este fișierul PDF atașat, cu amprenta SHA-256 {deal.fileSha256}, de {deal.fileSize} octeți. Prin semnare, părțile confirmă că au citit integral acest fișier și sunt de acord cu el.`
  - signer `proprietar`: `PROPRIETAR: Dl./Dna. {signer.nume}, CNP {signer.cnp}, act de identitate {signer.actIdentitate}, cetățean {signer.cetatenie}, domiciliat/ă în {signer.domiciliu}, telefon {signer.telefon}, email {signer.email}.`
  - signer `agentie`: `AGENȚIE: Trîmbițașu Estate, reprezentată de {signer.nume}.`
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit` (root and `worker/`) → PASS. Fix every exhaustive `Record<DocKind, …>` / `Record<SignerRole, …>` the compiler flags. If a test guarding "no CNP wording" trips on the new template, extend its exception to `contract_proprietar` like the sale reservation and say so in the commit.
- [ ] **Step 5: Commit** `Contract proprietar: tip, model și validări`.

---

### Task 2: Migration and document lifecycle in the Worker

**Files:**
- Create: `worker/migrations/0002_contract_proprietar.sql`, `worker/scripts/check-migration-0002.sh`
- Modify: `worker/src/routes/admin-documents.ts`, `src/lib/documente/api-types.ts`
- Test: `worker/test/admin.test.ts`

**Interfaces:**
- Produces:
  - Tables `documents`, `signers`, `events` rebuilt with `CHECK` lists extended: kind `+ 'contract_proprietar'`, role `+ 'agentie'`, event type `+ 'file_uploaded'`. `documents` gains `file_key TEXT`. Every other column, default, `REFERENCES` clause and index identical to `0001`. Order: `PRAGMA defer_foreign_keys = ON;` then per table `CREATE TABLE <t>_new (…)`, `INSERT INTO <t>_new (<explicit column list>) SELECT <same list> FROM <t>`, `DROP TABLE <t>`, `ALTER TABLE <t>_new RENAME TO <t>`, recreate that table's indexes. `0001` has no `ON DELETE` clauses; keep it that way.
  - `createDocument` for `contract_proprietar`: `deal` validated by Task 1's schema; prefill allowed only for `proprietar`; the `agentie` signer gets `fields = {"nume":"Vlad Nedelcu"}`, `expires_at = '9999-12-31T00:00:00.000Z'`, `token_hash = hashToken(newToken())` with the token discarded; response `links` contains only the owner's link.
  - `DocDetail.fileUploaded: boolean` (`file_key IS NOT NULL`).
  - `regenerateLink(env, id, "agentie")` → 400 `invalid` `Agenția semnează din administrare.`
  - `deleteDocument` also deletes everything under `contracts/<id>/` (generalise `sweepSignatures` to `sweepPrefix(env, prefix)`).
  - `KINDS` includes `contract_proprietar`.

- [ ] **Step 1: Failing worker tests**: `creates a contract with an owner link only` (links roles `["proprietar"]`; the `agentie` row has `expires_at` `9999-12-31T00:00:00.000Z` and `fields` `{"nume":"Vlad Nedelcu"}`); `refuses a contract without a file hash` (400); `does not regenerate the agency link` (400); `deleting a contract removes its file` (put `contracts/<id>/original.pdf`, delete, `env.FILES.get` → null).
- [ ] **Step 2: Run** `npm test` in `worker/` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Migration check on real-shaped data.** `check-migration-0002.sh` uses a scratch `--persist-to` dir under `$TMPDIR` and a temporary copy of the migrations folder holding only `0001` at first:
  1. `wrangler d1 migrations apply vlad-semnare --local --persist-to <dir>` with only `0001`.
  2. Insert: two requests (one linked to a document via `requests.document_id`), one document of each old kind with statuses `trimis`, `partial`, `semnat` (the `semnat` one with a `document_sha256`), one `anulat` with `cancelled_at`, signers in every state, events of several types referencing documents, requests and signers.
  3. Dump every row of `documents`, `signers`, `events`, `requests` ordered by id (`SELECT * … ORDER BY id`, JSON) to `before.json`.
  4. Add `0002` to the copy and run `migrations apply --local` again (same path the remote apply takes).
  5. Dump again to `after.json`; strip `file_key` (all NULL) from the documents rows; `diff` must be empty. `PRAGMA foreign_key_check` must print nothing. `SELECT sql FROM sqlite_master WHERE type='index'` must list the same index names as before.
  6. Delete the scratch dir.
- [ ] **Step 5: Run** worker `npm test`, the script, root `npx tsc --noEmit` → PASS.
- [ ] **Step 6: Commit** `Contract proprietar: migrare și ciclul documentului în Worker`.

---

### Task 3: Upload route and file serving for the admin

**Files:**
- Modify: `worker/src/routes/admin.ts`, `worker/src/routes/admin-documents.ts`, `src/lib/api.ts`
- Test: `worker/test/admin.test.ts`

**Interfaces:**
- Produces:
  - `PUT /admin/documents/:id/file` → `uploadContractFile(req, env, id)`. Rules in order: document exists and is `contract_proprietar` (else 404 / 400); status `anulat` → 409 `document_anulat`; any signer signed → 409 `fisier_blocat` `Contractul nu mai poate fi schimbat după prima semnătură.`; `Content-Length` missing → 411 `invalid`; over 5242880 → 413 `fisier_mare`; not equal to `deal.fileSize` → 400 `invalid`. Then `env.FILES.put(key, req.body, { sha256: deal.fileSha256, httpMetadata: { contentType: "application/pdf" } })`; a checksum rejection → 400 `fisier_corupt` `Fișierul primit nu corespunde amprentei. Încearcă din nou.` On success: `UPDATE documents SET file_key = ?2 WHERE id = ?1`, event `file_uploaded` with meta `{ size }`, 200 `{ ok: true }`. A repeat PUT of the same bytes returns 200 again.
  - The 32 KB JSON cap does not apply to this route (it never calls `readJson`).
  - `GET /admin/files/<key>` sends `Content-Type: application/pdf` for keys starting `contracts/`, `image/png` otherwise.
  - Client: `uploadContractFile(id: string, bytes: Uint8Array): Promise<void>` in `src/lib/api.ts` (admin bearer, raw body, `Content-Type: application/pdf`).

- [ ] **Step 1: Failing tests**: `stores the uploaded contract when the hash matches`; `rejects bytes that do not match the hash` (400 `fisier_corupt`, `env.FILES.get(key)` null); `accepts the same file twice`; `refuses a new file after a signature` (mark the owner signer signed in D1 → 409 `fisier_blocat`); `refuses a body over 5 MB` (Content-Length 5242881 → 413); `serves contracts as PDF`.
- [ ] **Step 2: Run** → FAIL. This run settles the spec's open point: if `rejects bytes that do not match the hash` cannot pass because R2 (miniflare) stores mismatched bytes, switch to the fallback: stream through `crypto.DigestStream("SHA-256")` with `tee()`, compare, delete the object on mismatch; say in the commit message which path was taken.
- [ ] **Step 3: Implement.** **Step 4: Run** worker `npm test` → PASS.
- [ ] **Step 5: Commit** `Contract proprietar: încărcarea fișierului`.

---

### Task 4: Agency signature and the file for signers

**Files:**
- Modify: `worker/src/routes/sign.ts`, `worker/src/routes/admin.ts`, `worker/src/index.ts`, `src/lib/api.ts`
- Test: `worker/test/sign.test.ts`, `worker/test/admin.test.ts`

**Interfaces:**
- Produces:
  - `sign.ts` splits `postSign` into `loadLink` (unchanged) + `signAs(req: Request, env: Env, link: Link, reload: () => Promise<unknown>): Promise<Response>` holding today's body unchanged except: field schema `signerFieldsSchema(link.kind, link.role)`; for `contract_proprietar` with `file_key` NULL → 409 `fisier_lipsa` `Contractul nu a fost încă încărcat.` (checked before storing the PNG). `postSign` = `signAs(req, env, await loadLink(env, token), () => loadLink(env, token))`.
  - `loadAgencyLink(env, documentId): Promise<Link>` selects the `agentie` signer by document id (404 if none, 410 `document_anulat` if cancelled). `POST /admin/documents/:id/sign` → `signAs(req, env, link, () => loadAgencyLink(env, id))`.
  - `Link` gains `fileKey: string | null`.
  - `GET /sign/:token` adds `fileReady: boolean` (true for other kinds).
  - `GET /sign/:token/file` → the R2 original, `Content-Type: application/pdf`, `Content-Disposition: inline; filename="contract.pdf"`, `Cache-Control: private, no-store`; 404 `fisier_lipsa` when not uploaded; same `loadLink` refusals as the other sign routes (cancelled → 410).
  - The existing partial download (`GET /sign/:token/document`) already redacts other parties; it needs no change beyond working for the new kind and role.
  - `src/lib/api.ts`: `SignInfo.fileReady`, `signAsAgency(id: string, body: SignBody)`, `contractFileUrl(token: string): string`, `getContractFile(token: string): Promise<Uint8Array>`.

- [ ] **Step 1: Failing tests:**
  - `owner cannot sign a contract before the file is uploaded` → 409 `fisier_lipsa`.
  - `agency signs from the admin` → 201, signer row signed, document `partial`.
  - `agency double sign stores one signature` → two concurrent POSTs: one 201, one 409 `deja_semnat`; one PNG under `signatures/<id>/agentie-`.
  - `contract completes after both sign, in either order` → status `semnat`, `document_sha256` set.
  - `serves the contract file to its signers only` → owner token 200 `application/pdf`; a token of another document cannot reach it.
  - `cancelled document file is not served` → 410 `document_anulat`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; all existing `sign.test.ts` cases stay unchanged and green.
- [ ] **Step 4: Run** worker `npm test`, root `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `Contract proprietar: semnătura agenției și fișierul pentru semnatari`.

---

### Task 5: PDF with the original pages

**Files:**
- Modify: `src/lib/pdf/input.ts`, `src/lib/pdf/layout.ts`, `src/lib/pdf/render.ts`
- Test: the existing suites next to them

**Interfaces:**
- Produces:
  - `renderPdf(d, evidence, signatures, withheld = [], original?: Uint8Array)`: with `original`, its pages are copied first (`PDFDocument.load(original)` + `copyPages`), each stamped while `evidence.inProgress` with the existing mark text at 8 pt red in its top margin; our pages follow, numbered on their own. Without `original`, output is what it is today for the same inputs.
  - Evidence signer line: when `telefon` is empty the `, telefon …` part is left out (the agency has no phone). Other lines unchanged.
  - `verifyOriginal(bytes: Uint8Array, sha256: string): Promise<void>` in `input.ts`: throws `FileMismatchError` (message `Fișierul contractului nu corespunde. Scrie-i lui Vlad.`) when the hex SHA-256 differs.

- [ ] **Step 1: Failing tests**: `renderPdf puts the original pages first` (2-page original built with pdf-lib in the test; result has `2 + ours` pages; first page size equals the original's); `original pages are stamped only while in progress` (layout- or content-level assertion); `agency evidence line has no phone`; `verifyOriginal rejects a changed file`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `PDF: paginile contractului încărcat`.

---

### Task 6: Signing page for the contract

**Files:**
- Modify: `src/components/semnare/SignFlow.tsx`, `src/components/semnare/state.ts`
- Test: `src/components/semnare/state.test.ts`

**Interfaces:**
- Consumes: Task 4 (`fileReady`, `contractFileUrl`, `getContractFile`), Task 5 (`renderPdf(..., original)`, `verifyOriginal`).
- Produces:
  - `Download` in `SignFlow.tsx`: for `doc.kind === "contract_proprietar"` also fetches `getContractFile(token)`, runs `verifyOriginal(bytes, doc.deal.fileSha256)` and passes the bytes as `original`. `FileMismatchError` shows its message like `TemplateVersionError` does.
  - `describeError` handles `fisier_lipsa` → `{ message: "Contractul nu a fost încă încărcat. Încearcă mai târziu.", terminal: undefined }` (not terminal).
  - Contract form additions (only when `info.kind === "contract_proprietar"`): when `!info.fileReady` show a panel `Documentul nu este încă pregătit` with the message above and no form. Otherwise a card above the fields with a link `Deschide contractul (PDF)` (`href={contractFileUrl(token)}`, `target="_blank"`, `rel="noopener"`), the file size, and a required checkbox `Am citit contractul` that also gates `ready`; `submitHint` takes `readContract?: boolean` (undefined for other kinds) and shows `Bifează „Am citit contractul”.` when it is the first thing missing.

- [ ] **Step 1: Failing tests** in `state.test.ts`: `fisier_lipsa is shown and retryable`; `submitHint asks to confirm reading the contract first`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npm run lint` → PASS.
- [ ] **Step 5: Commit** `Pagina de semnare: contractul proprietarului`.

---

### Task 7: Admin: create, upload, agency signature, PDF and export

**Files:**
- Modify: `src/components/admin/NewDocumentForm.tsx`, `src/components/admin/DocumentDetail.tsx`, `src/components/admin/files.ts`, `src/components/admin/export.ts`, `src/components/admin/state.ts`, and wherever the admin lists kinds (tabs, filters)
- Create: `src/components/admin/contractFile.ts`, `src/components/admin/AgencySign.tsx`
- Test: `src/components/admin/contractFile.test.ts`, `src/components/admin/export.test.ts`, `src/components/admin/state.test.ts`

**Interfaces:**
- Consumes: Task 3 `uploadContractFile`, Task 4 `signAsAgency`, Task 5 `renderPdf(..., original)`, `verifyOriginal`.
- Produces:
  - `checkContractFile(bytes: Uint8Array): Promise<{ ok: true; sha256: string; size: number } | { ok: false; message: string }>`, checks in order: size 0 or over 5242880 → `Fișierul trebuie să aibă cel mult 5 MB.`; first bytes not `%PDF-` → `Fișierul nu este un PDF. Exportă contractul din Word ca PDF.`; `PDFDocument.load` throws (encrypted or broken) → `PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat).` pdf-lib imported dynamically.
  - `propertiesForKind("contract_proprietar", list)` returns all active properties (like `fisa_vizionare`).
  - New-document form for this kind: a file input (`accept="application/pdf"`) instead of deal fields, owner prefill only; on submit: `checkContractFile` → `createDocument({ kind, propertySlug, propertyTitle, deal: { fileSha256, fileSize: String(size) }, prefill })` → `uploadContractFile(id, bytes)` → show the owner's LinkCard. On upload failure: `Documentul a fost creat, dar fișierul nu s-a încărcat. Încearcă din nou din pagina documentului.` with a link to the document.
  - `DocumentDetail` for a contract: when `!fileUploaded`, a picker `Încarcă fișierul contractului` (same checks; hash must equal `dealFields.fileSha256`, else `Alege exact fișierul folosit la crearea documentului.`); when the agency signer is unused and status is not `anulat`, the button `Semnează ca agenție` opens `AgencySign`; the agency signer never gets a LinkCard or regenerate button.
  - `AgencySign({ doc, onSigned })`: name input prefilled `Vlad Nedelcu`, consent checkbox `Am citit contractul și sunt de acord cu el.`, the existing signature canvas; submit hashes `canonicalText({ template, deal, signers: { agentie: { nume } } }, "agentie")` the same way the signing page does and calls `signAsAgency`.
  - `makePdf(d, signatures, original?)` passes `original` to `renderPdf`; `loadOriginal(d: DocDetail): Promise<Uint8Array | undefined>` fetches `contracts/<id>/original.pdf` with the existing admin file getter and runs `verifyOriginal`.
  - Export ZIP: each uploaded contract adds `<fileBase(d)>-original.pdf`; `ExportItem` gains `original?: Uint8Array`.

- [ ] **Step 1: Failing tests**: `checkContractFile` cases (empty, 5242881 bytes, a `.docx` header `PK\x03\x04`, a tiny valid pdf-lib PDF → ok with its hex hash, a broken PDF → load error message); `export includes the contract original`; `contracts offer every active property`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npm run lint` → PASS.
- [ ] **Step 5: Commit** `Administrare: contract proprietar, semnătura agenției, export`.

---

### Task 8: Privacy text and runbook

**Files:**
- Modify: `src/app/confidentialitate/page.tsx`, `src/app/confidentialitate/page.test.ts`, `worker/README.md`

- [ ] **Step 1: Privacy page.** Add, without changing any existing sentence or any string `page.test.ts` asserts:
  - "Ce date colectăm": for the owner contract, the owner's data in the signer block (same list as the sale reservation) plus the uploaded contract file, which may contain CNP and identity document data written by the agency; it is shown only to the contract's parties and to the agency.
  - "De ce le folosim și pe ce temei": a bullet `contractul cu proprietarul`: the contract (lit. b) and the Legea nr. 129/2019 obligation (lit. c), since the owner is the seller.
  - "Cât timp le păstrăm": a bullet for owner contracts: 5 years from the end of the contract with the agency, same art. 21 rule as the reservations.
  - A test asserting these three additions.
- [ ] **Step 2: Runbook** in `worker/README.md`, after merge and in this order: (1) back up: `npx wrangler d1 export vlad-semnare --remote --output backup-<date>.sql` (kept outside the repo) and note D1 Time Travel as the second restore path; (2) `npx wrangler d1 migrations apply vlad-semnare --remote`; (3) `npm run deploy`; (4) check: `SELECT sql FROM sqlite_master WHERE name='documents'` shows `contract_proprietar`, the row counts match the backup, and the signed document's PDF still opens with its stored hash.
- [ ] **Step 3:** `npm test`, `npm run build` (no env) → OK.
- [ ] **Step 4: Commit** `Confidențialitate și runbook: contract proprietar`.

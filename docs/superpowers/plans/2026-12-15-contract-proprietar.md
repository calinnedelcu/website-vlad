# Contract proprietar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a fourth document type, an uploaded owner contract signed by the owner (link) and the agency (admin), and let every signer download the document at every stage.

**Architecture:** The contract reuses the template/hash machinery: a short `contract_proprietar@1` template whose hashed text contains the PDF's SHA-256, carried in `deal` fields. The PDF goes to R2 through a dedicated streaming upload route; R2 verifies the hash. The final PDF is the original's pages followed by our rendered signature and evidence pages. Partly signed downloads are redacted on the Worker and marked in the PDF.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript, zod, pdf-lib, vitest; Cloudflare Worker, D1, R2, `@cloudflare/vitest-pool-workers`.

**Spec:** `docs/superpowers/specs/2026-12-15-contract-proprietar-design.md` (builds on `2026-12-12-admin-semnare-design.md`).

## Global Constraints

- Run Node tools with `export PATH="/d/Tools/nodejs:$PATH"`. Site tests: `npm test` at the repo root. Worker tests: `npm test` in `worker/`. Both `npx tsc --noEmit` and `npm run lint` stay clean.
- Commits: author and committer `Tudoran Rares <267998460+Kapi-5678@users.noreply.github.com>`; no Claude attribution of any kind.
- Never push to `main`; never run `wrangler d1 migrations apply --remote` or `npm run deploy` (Rares does that after merge).
- Workers Free: 10 ms CPU per request. The Worker never hashes or parses the uploaded PDF.
- `0001_init.sql` is not edited. New schema goes in `worker/migrations/0002_contract_proprietar.sql`.
- Upload limit: 5 MB = `5 * 1024 * 1024` bytes.
- UI text is Romanian, with diacritics (ș ț ă î â). Exact strings in this plan are used verbatim.
- In-progress mark text: `ÎN CURS DE SEMNARE – nu este documentul final`.
- R2 key of the original: `contracts/<documentId>/original.pdf`.
- New error codes: `fisier_lipsa` (409), `fisier_blocat` (409), `fisier_corupt` (400), `fisier_mare` (413).
- No em dashes in UI copy other than the en dash already in the mark text above.

## Review Focus

- The owner opens the link before Vlad's upload finished: the page says the document is not ready, and signing is refused with `fisier_lipsa` (Task 4).
- Vlad's upload fails mid-way and he retries the same file: the retry succeeds; a different file is refused (Task 3).
- Vlad double-taps "Semnează ca agenție": exactly one signature is stored, the second call gets `deja_semnat` (Task 4).
- A client downloads while only the owner has signed: the response holds no owner phone, address, email, birthdate or IP (Task 4).
- Vlad picks a Word file renamed to .pdf, or an encrypted PDF: a clear message before anything is created (Task 7).

---

### Task 1: Shared types, contract template and schemas

**Files:**
- Modify: `src/lib/documente/types.ts`, `src/lib/documente/index.ts`, `src/lib/documente/schema.ts`, `src/lib/documente/canonical.ts`, `src/lib/pdf/layout.ts` (only the `ROLE_LABEL` import)
- Create: `src/lib/documente/templates/contract-proprietar.ts`
- Test: `src/lib/documente/schema.test.ts`, `src/lib/documente/canonical.test.ts` (create if absent; else extend)

**Interfaces:**
- Produces:
  - `DocKind` gains `"contract_proprietar"`; `SignerRole` gains `"agentie"`.
  - `Template.roleKeys?: Partial<Record<SignerRole, (keyof SignerFields)[]>>`: keys for a role when they differ from `signerKeys`.
  - `signerKeysFor(t: Template, role: SignerRole): (keyof SignerFields)[]` exported from `index.ts`.
  - `signerFieldsSchema(kind: DocKind, role?: SignerRole)`: uses `signerKeysFor` when `role` is given.
  - `dealFieldsSchema("contract_proprietar")`: strict object, `fileSha256` required `/^[0-9a-f]{64}$/`, `fileSize` required decimal string of an integer 1..5242880.
  - `renderBlocks(d, viewer?, withheld?: SignerRole[])`: a signer block whose role is in `withheld` renders `Date completate de <ROL>; apar în documentul final.`; `canonicalText` is unchanged and never passes `withheld`.
  - `ROLE_LABEL` moves from `src/lib/pdf/layout.ts` to `src/lib/documente/types.ts` (layout imports it from there) and gains `agentie: "AGENȚIE"`; the `Se completează de …` text in `renderBlocks` uses `ROLE_LABEL` (so `AGENȚIE`, not `AGENTIE`). Existing roles' text is unchanged.
  - `contractProprietar: Template`: kind `contract_proprietar`, version `contract_proprietar@1`, title `CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR`, roles `["proprietar", "agentie"]`, dealKeys `["fileSha256", "fileSize"]`, signerKeys = `rezervareVanzare.signerKeys`, roleKeys `{ agentie: ["nume"] }`.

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
it("withheld blocks hide a signed party's data", () => {
  const d = { template: getTemplate("contract_proprietar"), deal: { fileSha256: "b".repeat(64), fileSize: "1000" },
    signers: { proprietar: { nume: "Ion Pop", domiciliu: "Str. X 1" } as never } };
  const text = renderBlocks(d, "agentie", ["proprietar"]).map((b) => b.text).join("\n");
  expect(text).toContain("Date completate de PROPRIETAR; apar în documentul final.");
  expect(text).not.toContain("Str. X 1");
});
```
Also: existing canonical snapshots/tests for the three old templates still pass unchanged (their `canonicalText` must not change).

- [ ] **Step 2: Run, expect failures** — `npm test -- src/lib/documente` → FAIL (unknown kind).
- [ ] **Step 3: Implement** the interfaces above. Template blocks, verbatim:
  - heading `CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR`
  - para `Contractul semnat este fișierul PDF atașat, cu amprenta SHA-256 {deal.fileSha256}, de {deal.fileSize} octeți. Prin semnare, părțile confirmă că au citit integral acest fișier și sunt de acord cu el.`
  - signer `proprietar`: `PROPRIETAR: Dl./Dna. {signer.nume}, cetățean {signer.cetatenie}, domiciliat/ă în {signer.domiciliu}, născut/ă la data de {signer.dataNasterii}, telefon {signer.telefon}, email {signer.email}.`
  - signer `agentie`: `AGENȚIE: Trîmbițașu Estate, reprezentată de {signer.nume}.` (the legal entity name is an open agency item; the name matches `site.agency`).
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit` → PASS. Fix any exhaustive `Record<DocKind, …>` / `Record<SignerRole, …>` the compiler flags with the Romanian label `Contract proprietar` / `Agenție`.
- [ ] **Step 5: Commit** `Contract proprietar: tip, model și validări`.

---

### Task 2: Migration and document lifecycle in the Worker

**Files:**
- Create: `worker/migrations/0002_contract_proprietar.sql`, `worker/scripts/check-migration-0002.sh`
- Modify: `worker/src/routes/admin-documents.ts`, `src/lib/documente/api-types.ts`
- Test: `worker/test/admin.test.ts`

**Interfaces:**
- Consumes: Task 1 types and schemas.
- Produces:
  - Tables `documents`, `signers`, `events` rebuilt with `CHECK` lists extended: kind `+ 'contract_proprietar'`, role `+ 'agentie'`, event type `+ 'file_uploaded'`. `documents` gains `file_key TEXT` (NULL until the upload succeeds). All indexes recreated; foreign keys kept; rows copied. Statement order: `PRAGMA defer_foreign_keys = ON;` then per table create `<t>_new`, `INSERT INTO <t>_new SELECT …`, `DROP TABLE <t>`, `ALTER TABLE <t>_new RENAME TO <t>`, recreate indexes.
  - `createDocument` for `contract_proprietar`: `deal` validated by Task 1 schema; prefill allowed only for `proprietar`; the `agentie` signer gets `fields = {"nume":"Vlad Nedelcu"}`, `expires_at = '9999-12-31T00:00:00.000Z'`, `token_hash = hashToken(newToken())` with the token discarded; response `links` contains only the owner's link.
  - `DocDetail.fileUploaded: boolean` (`file_key IS NOT NULL`); `DocSummary` unchanged apart from the kind.
  - `regenerateLink(env, id, "agentie")` → 400 `invalid` `Agenția semnează din administrare.`
  - `deleteDocument` also deletes every R2 object under `contracts/<id>/` (same list+delete loop as `sweepSignatures`, generalised to `sweepPrefix(env, prefix)`).
  - `listDocuments(env, "contract_proprietar")` works (KINDS extended).

- [ ] **Step 1: Failing worker tests**: `creates a contract with an owner link only`, asserting `res.links.map(l => l.role)` equals `["proprietar"]`, the D1 row for `agentie` has `expires_at` `9999-12-31T00:00:00.000Z` and `fields` `{"nume":"Vlad Nedelcu"}`; `refuses a contract without a file hash` (400); `does not regenerate the agency link` (400); `deleting a contract removes its file` (put `contracts/<id>/original.pdf` in `env.FILES`, delete, `env.FILES.get` → null).
- [ ] **Step 2: Run** `npm test` in `worker/` → FAIL.
- [ ] **Step 3: Implement** the migration and route changes above.
- [ ] **Step 4: Migration-with-rows check.** `check-migration-0002.sh` uses a scratch `--persist-to` dir under `$TMPDIR`: applies `0001` with `wrangler d1 execute vlad-semnare --local --persist-to <dir> --file migrations/0001_init.sql`, inserts one request, one document of each old kind, two signers and three events, applies `0002`, then prints `SELECT count(*)` for the three tables and `PRAGMA foreign_key_check`. Expected: same counts before and after, empty foreign key check. Delete the scratch dir at the end.
- [ ] **Step 5: Run** worker `npm test`, the script, root `npx tsc --noEmit` → PASS.
- [ ] **Step 6: Commit** `Contract proprietar: migrare și ciclul documentului în Worker`.

---

### Task 3: Upload route and file serving for the admin

**Files:**
- Modify: `worker/src/routes/admin.ts`, `worker/src/routes/admin-documents.ts`, `src/lib/api.ts`
- Test: `worker/test/admin.test.ts`

**Interfaces:**
- Produces:
  - `PUT /admin/documents/:id/file` → `uploadContractFile(req, env, id)`. Rules in order: document exists and is `contract_proprietar` (else 404/400); status `anulat` → 409 `document_anulat`; any signer `signed` → 409 `fisier_blocat` `Contractul nu mai poate fi schimbat după prima semnătură.`; `Content-Length` missing → 411 `invalid`; over 5242880 → 413 `fisier_mare`; not equal to `deal.fileSize` → 400 `invalid`. Then `env.FILES.put(key, req.body, { sha256: deal.fileSha256, httpMetadata: { contentType: "application/pdf" } })`; a checksum rejection → 400 `fisier_corupt` `Fișierul primit nu corespunde amprentei. Încearcă din nou.`. On success: `UPDATE documents SET file_key = ?2 WHERE id = ?1`, event `file_uploaded` with meta `{ size }`, return 200 `{ ok: true }`. A repeat PUT of the same bytes returns 200 again.
  - The 32 KB JSON cap does not apply to this route (it never calls `readJson`).
  - `GET /admin/files/<key>` sends `Content-Type: application/pdf` for keys starting `contracts/`, `image/png` otherwise.
  - Client: `uploadContractFile(id: string, bytes: Uint8Array): Promise<void>` in `src/lib/api.ts` (admin bearer, raw body, `Content-Type: application/pdf`).

- [ ] **Step 1: Failing tests**: `stores the uploaded contract when the hash matches`; `rejects bytes that do not match the hash` (expects 400 `fisier_corupt` and `env.FILES.get(key)` null); `accepts the same file twice`; `refuses a new file after a signature` (mark the owner signer `signed` directly in D1 → 409 `fisier_blocat`); `refuses a body over 5 MB` (Content-Length 5242881 → 413); `serves contracts as PDF`.
- [ ] **Step 2: Run** → FAIL. **This run also settles the spec's open point:** if `rejects bytes that do not match the hash` cannot pass because R2 (miniflare) stores mismatched bytes, switch to the spec fallback: stream through `crypto.DigestStream("SHA-256")` with `tee()`, compare, and delete the object on mismatch; record in the commit message which path was taken.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** worker `npm test` → PASS.
- [ ] **Step 5: Commit** `Contract proprietar: încărcarea fișierului`.

---

### Task 4: Signing routes: agency signature, file for signers, partial download

**Files:**
- Modify: `worker/src/routes/sign.ts`, `worker/src/routes/admin.ts`, `worker/src/index.ts`, `src/lib/api.ts`
- Test: `worker/test/sign.test.ts`, `worker/test/admin.test.ts`

**Interfaces:**
- Produces:
  - `sign.ts` splits `postSign` into `loadLink` (unchanged) + `signAs(req: Request, env: Env, link: Link, reload: () => Promise<unknown>): Promise<Response>` holding today's body unchanged except: field schema `signerFieldsSchema(link.kind, link.role)`; for `contract_proprietar`, `file_key` NULL → 409 `fisier_lipsa` `Contractul nu a fost încă încărcat.` (checked before storing the PNG). `postSign` = `signAs(req, env, await loadLink(env, token), () => loadLink(env, token))`.
  - `loadAgencyLink(env, documentId): Promise<Link>` selects the `agentie` signer by document id (404 if none, 410 `document_anulat` if cancelled). `POST /admin/documents/:id/sign` → `signAs(req, env, link, () => loadAgencyLink(env, id))`.
  - `Link` gains `fileKey: string | null`.
  - `GET /sign/:token` adds `fileReady: boolean` (true for non-contract kinds).
  - `GET /sign/:token/file` → the R2 original, `Content-Type: application/pdf`, `Content-Disposition: inline; filename="contract.pdf"`, `Cache-Control: private, no-store`; 404 `fisier_lipsa` when not uploaded; same `loadLink` refusals as the other sign routes.
  - `GET /sign/:token/document` no longer returns 409 `incomplet`. Response adds `status: DocStatus` and per signer `state`. When `status !== "semnat"`: `documentSha256: null`; the caller's own signer has full `fields`, `signedAt`, `ip` only if signed (else `fields: {}`); every other signer has `fields: { nume }` if signed (else `{}`), `ip: null`, `telefon` absent; `signatures` holds only signed roles. When `semnat`, output is exactly today's.
  - `src/lib/api.ts`: `SignInfo` and `SignedDocument` updated to the shapes above; `signAsAgency(id: string, body: SignBody)`, `contractFileUrl(token: string): string`, `getContractFile(token: string): Promise<Uint8Array>`.

- [ ] **Step 1: Failing tests** (each name is the test name):
  - `owner cannot sign a contract before the file is uploaded` → 409 `fisier_lipsa`.
  - `agency signs from the admin` → 201, signer row `signed`, document `partial`.
  - `agency double sign stores one signature` → two concurrent POSTs: one 201, one 409 `deja_semnat`; one PNG under `signatures/<id>/agentie-`.
  - `contract completes after both sign, in either order` → status `semnat` and `document_sha256` set.
  - `partial download hides the other party's data` → on a `rezervare_vanzare`, the owner signs, then the client (unsigned) downloads: the owner entry equals `{ role: "proprietar", state: "signed", fields: { nume }, ip: null, signedAt }` with no `telefon`; the client entry has `fields: {}`; `documentSha256` is null; `signatures` has only `proprietar`.
  - `serves the contract file to its signers only` → owner token 200 `application/pdf`; token of another document's signer cannot read it (it reads its own document or 404).
  - `cancelled document file is not served` → 410 `document_anulat`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Keep the existing `sign.test.ts` cases passing unchanged except the one expecting 409 `incomplet`, which is rewritten to expect the redacted shape (say so in the commit).
- [ ] **Step 4: Run** worker `npm test`, root `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `Contract proprietar: semnătura agenției, fișierul pentru semnatari, descărcare parțială`.

---

### Task 5: PDF: partial state, in-progress mark, original pages

**Files:**
- Modify: `src/lib/pdf/input.ts`, `src/lib/pdf/layout.ts`, `src/lib/pdf/render.ts`
- Test: `src/lib/pdf/layout.test.ts`, `src/lib/pdf/render.test.ts` (extend the existing suites)

**Interfaces:**
- Consumes: Task 1 `renderBlocks(..., withheld)`, Task 4 response shapes.
- Produces:
  - `PdfSource` gains `status: DocStatus`, signer `state: SignerState`, optional `viewer?: SignerRole`. `DocDetail` already satisfies it (admin passes no viewer and full data).
  - `Evidence` gains `complete: boolean`; signer `signedAt` may be `""` (unsigned).
  - `toPdfInput(d)`: `complete = d.status === "semnat"`; `data.signers` contains only signers with `state === "signed"`; when not complete and a `viewer` is set, other signed roles go into `withheld`. Returns `{ data, evidence, withheld }`.
  - `layoutDocument(d, evidence, measure, width, withheld?)`: Semnături lists an unsigned signer as `<ROL>: nesemnat încă` with no image box. Evidence section: when not complete, the hash line reads `SHA-256 al textului complet: se calculează după ultima semnătură`, and each signer line is `<ROL>: <nume>, semnat la <dată> (Europe/Bucharest)` (no telefon, no IP) or `<ROL>: nesemnat încă`. When complete, unchanged.
  - `renderPdf(d, evidence, signatures, opts?: { withheld?: SignerRole[]; original?: Uint8Array })`: when `!evidence.complete`, every page we draw gets the mark text in red (`rgb(0.7, 0.1, 0.1)`, bold 9 pt) centred at the top above the header; with `original`, its pages are copied first (`PDFDocument.load(original)` + `copyPages`), each stamped with the mark at 8 pt in its top margin when incomplete, then our pages follow. Our page numbering counts our pages only.
  - `verifyOriginal(bytes: Uint8Array, sha256: string): Promise<void>` in `input.ts`: throws `FileMismatchError` (message `Fișierul contractului nu corespunde. Scrie-i lui Vlad.`) when the hex SHA-256 differs.

- [ ] **Step 1: Failing tests**: `partial layout lists unsigned signers and hides phone and IP`; `complete layout is unchanged` (existing expectations, untouched); `renderPdf marks every page while incomplete` (render with `complete: false`, parse with `PDFDocument.load`, assert page count and that each page's content stream contains the mark: use the existing test's text-extraction helper or check `pdf.getPages().length` plus a layout-level assertion for the mark); `renderPdf puts the original pages first` (build a 2-page original with pdf-lib in the test; result has `2 + ours` pages; first page size equals the original's); `verifyOriginal rejects a changed file`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `PDF: stare parțială, marcaj și paginile contractului`.

---

### Task 6: Signing page

**Files:**
- Modify: `src/components/semnare/SignFlow.tsx`, `src/components/semnare/state.ts`
- Create: `src/components/semnare/DownloadButton.tsx`
- Test: `src/components/semnare/state.test.ts`

**Interfaces:**
- Consumes: Task 4 API (`getSign`, `getSignedDocument`, `contractFileUrl`, `getContractFile`), Task 5 (`toPdfInput`, `renderPdf`, `verifyOriginal`).
- Produces:
  - `DownloadButton({ token, role }: { token: string; role: SignerRole })`: fetches `getSignedDocument`, for a contract also `getContractFile` + `verifyOriginal`, renders with `viewer: role`, saves as `document-semnat.pdf` when `status === "semnat"`, else `document-in-curs-de-semnare.pdf`. Label `Descarcă documentul semnat` when complete, else `Descarcă documentul (în curs de semnare)`. Errors through `describeError` / the error messages above, shown with `role="alert"`.
  - Shown on the form screen (above the form), the waiting screen and the complete screen (replacing today's `Complete` download code).
  - `describeError` handles `fisier_lipsa` → `{ message: "Contractul nu a fost încă încărcat. Încearcă mai târziu.", terminal: undefined }` (not terminal: the owner can retry).
  - Contract form additions (only when `info.kind === "contract_proprietar"`): when `!info.fileReady` show a panel `Documentul nu este încă pregătit` with the message above and no form. Otherwise a card above the fields with a link `Deschide contractul (PDF)` (`href={contractFileUrl(token)}`, `target="_blank"`, `rel="noopener"`) and a required checkbox `Am citit contractul` that also gates `ready` (and `submitHint` shows `Bifează „Am citit contractul”.` when it is the first thing missing).

- [ ] **Step 1: Failing tests** in `state.test.ts`: `fisier_lipsa is shown and retryable`; `submitHint asks to confirm reading the contract first` (extend `submitHint` input with `readContract?: boolean`, undefined for other kinds).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npm run lint` → PASS.
- [ ] **Step 5: Browser check** with a local Worker (`npx wrangler dev` in `worker/` with a local `.dev.vars` holding test-only values, never the real secrets) and `npm run dev` with `NEXT_PUBLIC_API_URL=http://localhost:8787`: open an owner link before upload (not-ready panel), after upload (card, checkbox, download marked as in progress), after signing (waiting screen download). Stop both servers afterwards.
- [ ] **Step 6: Commit** `Pagina de semnare: contract și descărcare în orice etapă`.

---

### Task 7: Admin: create, upload, agency signature, PDF and export

**Files:**
- Modify: `src/components/admin/NewDocumentForm.tsx`, `src/components/admin/DocumentDetail.tsx`, `src/components/admin/files.ts`, `src/components/admin/export.ts`, `src/components/admin/state.ts`, plus the admin kind labels/tabs wherever `DocKind` is listed
- Create: `src/components/admin/contractFile.ts`, `src/components/admin/AgencySign.tsx`
- Test: `src/components/admin/contractFile.test.ts`, `src/components/admin/export.test.ts`, `src/components/admin/state.test.ts`

**Interfaces:**
- Consumes: Task 3 `uploadContractFile`, Task 4 `signAsAgency`, Task 5 `renderPdf(..., { original })`, `verifyOriginal`.
- Produces:
  - `checkContractFile(bytes: Uint8Array): Promise<{ ok: true; sha256: string; size: number } | { ok: false; message: string }>` in `contractFile.ts`, checks in order: size 0 or over 5242880 → `Fișierul trebuie să aibă cel mult 5 MB.`; first bytes not `%PDF-` → `Fișierul nu este un PDF. Exportă contractul din Word ca PDF.`; `PDFDocument.load` throws (encrypted or broken) → `PDF-ul nu poate fi citit (este protejat cu parolă sau deteriorat).` pdf-lib is imported dynamically.
  - `propertiesForKind("contract_proprietar", list)` returns all active properties (like `fisa_vizionare`).
  - New-document form for this kind: a file input (`accept="application/pdf"`) instead of deal fields and owner prefill only; on submit: `checkContractFile` → `createDocument({ kind, propertySlug, propertyTitle, deal: { fileSha256, fileSize: String(size) }, prefill })` → `uploadContractFile(id, bytes)` → show the owner's LinkCard. On upload failure: message `Documentul a fost creat, dar fișierul nu s-a încărcat. Încearcă din nou din pagina documentului.` and a link to the document.
  - `DocumentDetail` for a contract: when `!fileUploaded`, a file picker `Încarcă fișierul contractului` (same checks; the chosen file's hash must equal `dealFields.fileSha256`, else `Alege exact fișierul folosit la crearea documentului.`); when the agency signer is `unused` and status is not `anulat`, the button `Semnează ca agenție` opens `AgencySign`; the agency signer never gets a LinkCard or regenerate button.
  - `AgencySign({ doc, onSigned })`: name input prefilled `Vlad Nedelcu`, consent checkbox `Am citit contractul și sunt de acord cu el.`, `SignatureCanvas`, submit computes `canonicalText({ template, deal, signers: { agentie: { nume } } }, "agentie")` hash and calls `signAsAgency`; errors via the admin's existing error display.
  - `makePdf(d, signatures, original?)` passes `original` to `renderPdf`; `loadOriginal(d: DocDetail): Promise<Uint8Array | undefined>` fetches `contracts/<id>/original.pdf` with the existing admin file getter and runs `verifyOriginal` against `d.dealFields.fileSha256`.
  - Export ZIP: each uploaded contract adds `<fileBase(d)>-original.pdf`; `ExportItem` gains `original?: Uint8Array`.

- [ ] **Step 1: Failing tests**: `checkContractFile` cases (empty, 5242881 bytes, a `.docx` header `PK\x03\x04`, a tiny valid pdf-lib PDF → ok with its hex hash, an encrypted-looking broken PDF → load error message); `export includes the contract original`; `contracts offer every active property`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npm run lint` → PASS.
- [ ] **Step 5: Browser check** (same local setup as Task 6): create a contract with a real PDF, sign as agency, open the owner link and sign, download from admin and from the owner page; the final PDF has the original pages first and no mark. Stop the servers.
- [ ] **Step 6: Commit** `Administrare: contract proprietar, semnătura agenției, export`.

---

### Task 8: Privacy text and runbook

**Files:**
- Modify: the privacy page source (`src/app/confidentialitate/page.tsx` or the content file it renders), `worker/README.md` (or the runbook file the base feature added)

**Interfaces:** none.

- [ ] **Step 1:** Privacy page: add that, for owner contracts, the uploaded contract file (which may contain CNP and identity document data written by the agency) is stored with the signed document, is shown only to the parties of that contract and to the agency, and is kept for the same period as the other signed documents. Keep the existing placeholder `[se stabilește de agenție]` for the period.
- [ ] **Step 2:** Runbook: after merge, `npx wrangler d1 migrations apply vlad-semnare --remote` then `npm run deploy` in `worker/`, in that order; how to check (`wrangler d1 execute vlad-semnare --remote --command "SELECT sql FROM sqlite_master WHERE name='documents'"` shows `contract_proprietar`).
- [ ] **Step 3:** Run the writing-pass skill on the new privacy and runbook text. `npm run build` (no env) → OK.
- [ ] **Step 4: Commit** `Confidențialitate și runbook: contract proprietar`.

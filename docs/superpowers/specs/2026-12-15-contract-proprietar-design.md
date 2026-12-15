# Owner contract (uploaded PDF) and download at every stage

Date: 2026-12-15. Owner: Rares. User: Vlad Nedelcu. Builds on
`2026-12-12-admin-semnare-design.md` (the live admin and signing system).

## Why

Vlad signs a contract with each property owner on behalf of the agency, and
the wording differs from owner to owner. The three fixed templates cannot
carry that. He wants to upload the contract he already wrote, have the owner
sign it on the phone like the other documents, sign it himself for the
agency, and keep the result in the admin.

Separately, every signer should be able to download the document from their
signing page at any stage (to read it before signing, and to keep a copy after
signing while the other side has not signed yet), for every document type.

## Goals

- New document type **Contract proprietar** in the admin.
  - Vlad uploads a PDF (at most 5 MB), picks the property (or types a title,
    as today), and creates the document.
  - Two signers: the **owner** (via a link, like today) and the **agency**
    (Vlad, from the admin document page, button "Semnează ca agenție").
  - The owner's signing page lets them open the PDF, tick "Am citit
    contractul", fill in the owner fields, consent and sign.
  - The final PDF is Vlad's original pages, unchanged, followed by a
    signature page with both signatures, dates and the evidence.
- **Download at every stage, all four document types.** The signing page
  always offers a download. The admin document page already does.
- A partly signed PDF must never pass for a final one.

## Non-goals

- Editing the uploaded PDF, or filling fields inside it.
- More than one owner or more than one agency signer.
- Rendering the PDF pages inside our own page (the phone's PDF viewer is used).
- CNP and ID series. They are decided separately (GDPR check pending) and
  will apply to the owner fields here too when approved.

## Anti-goals

- The file the owner signed can be swapped afterwards, or two people can sign
  different files under one document.
- A partly signed download looks complete.
- The upload pushes a request over the 10 ms CPU limit of the Workers Free plan.
- The live site changes for visitors.

## Constraints

Everything in the base design still holds (Workers Free, D1, R2, static site
on GitHub Pages, no secrets in the public repo, Romanian UI, browser-side PDF
with pdf-lib). In addition:

- D1 is live. Schema changes go in a new migration `0002_*.sql`; `0001` is
  not edited. SQLite cannot alter a `CHECK` constraint, so the tables whose
  `CHECK` lists change (`documents.kind`, `signers.role`, `events.type`) are
  rebuilt in the migration (create new, copy rows, drop old, rename), keeping
  every index and foreign key. At the time of writing the tables are empty,
  but the migration must still copy rows correctly.
- Workers Free: 10 ms CPU per request, 100 MB request body. The Worker must
  not hash or parse the PDF itself (see Upload).

## Approaches considered

- **How the contract gets in:** paste text into the admin (looks like the
  other documents, loses Word formatting), or **upload the PDF** (exact
  document, owner reads it in the phone's viewer). Rares chose upload.
- **How Vlad signs:** his own signing link like a client (one more link to
  manage; whoever holds it signs as the agency), or **from the admin**,
  already logged in. Rares chose the admin.

## Design

### Data

- `documents.kind` gains `contract_proprietar`.
- `documents` gains `file_key TEXT` (R2 key of the uploaded PDF), NULL until
  the upload succeeds and for the other kinds. The file's SHA-256 and size
  live in `deal_fields` as `fileSha256` and `fileSize` (set at creation), so
  the existing template text and hashing carry them with no extra columns
  (plan-time decision).
- `signers.role` gains `agentie`. A contract has one `proprietar` and one
  `agentie` signer. The `agentie` signer has no usable link: its `token_hash`
  is the hash of a random token that is never shown (the column is NOT NULL
  UNIQUE), so `/sign/<token>` can never reach it.
- `events.type` gains `file_uploaded`.
- `deal_fields` for this kind: `{ fileSha256, fileSize }` only (the contract
  carries its own terms).

### Template (text that is hashed)

A new template `contract_proprietar@1` in `src/lib/documente/templates/`, like
the others, so the existing hash, render and evidence code keeps working. Its
blocks are short: a title, the property, the sentence "Contractul semnat este
fișierul PDF atașat, cu amprenta SHA-256 {deal.fileSha256}, de {deal.fileSize}
octeți.", and a signer block per role with the owner fields (the same owner
fields as the sale reservation) and, for the agency, the fixed agency
identity plus "reprezentată de {signer.nume}". Because the file hash is inside
the hashed text, each signer's `text_sha256` binds their signature to that
exact file.

### Upload (admin)

1. In the browser, the admin computes SHA-256 of the file (WebCrypto) and
   checks: PDF magic bytes `%PDF-`, size ≤ 5 MB, and that pdf-lib can load it
   (rejects broken or encrypted files with a clear message).
2. `POST /admin/documents` with `kind: "contract_proprietar"` creates the
   document and signers as today, plus `fileSha256` and `fileSize`, and
   returns the document id and the owner's link. Status `trimis`.
3. `PUT /admin/documents/:id/file` with the raw bytes (Bearer, body limit
   5 MB for this route only). The Worker streams the body to R2 at
   `contracts/<docId>/original.pdf` with `put(key, body, { sha256 })` so R2
   itself rejects bytes that do not match the stored hash; the Worker does
   not hash. Allowed only while no signer has signed and the document is not
   `anulat`; a second PUT with the same hash is idempotent (a retry after a
   failed upload). A different file is rejected by R2, because the hash is
   fixed at creation and is part of the hashed text.
4. Until the file exists in R2, the owner's signing page says the document
   is not ready yet, and signing is refused (409 `fisier_lipsa`).
5. The file cannot be replaced, before or after a signature. To change it,
   Vlad cancels the document and creates a new one (the old owner link then
   shows "Document anulat").

The admin form uploads right after creating the document and shows the
owner's link only when the upload succeeded; a failed upload can be retried
from the document page.

### Owner signing page

- Shows the contract card: title, property, a button "Deschide contractul
  (PDF)" that opens the file in a new tab (the phone's viewer), and the file
  size. The file is served by `GET /sign/:token/file` (token-authorized, only
  for the signers of that document, `Content-Type: application/pdf`,
  `Content-Disposition: inline`).
- A required checkbox "Am citit contractul" before the form, in addition to
  the existing consent.
- Then the existing owner fields, consent and signature pad, unchanged.

### Agency signature (admin)

- The document page of a `contract_proprietar` shows "Semnează ca agenție"
  while the agency signer is `unused` and the document is not `anulat`.
- It opens the same signature pad, with the agency representative's name
  prefilled "Vlad Nedelcu" (editable), and the same consent checkbox.
- `POST /admin/documents/:id/sign` (Bearer) runs the same atomic signing as
  `POST /sign/:token` (same body limit, same PNG checks, same
  `UPDATE … WHERE state='unused'` with a changes check, same status update in
  one batch), for the `agentie` signer of that document. IP and user agent
  are recorded as for any signer.
- Order is free: Vlad can sign before or after the owner.

### Download at every stage (all kinds)

- `GET /sign/:token/document` stops refusing incomplete documents (today it
  returns 409 `incomplet`). It returns the document data and the `status`.
- What a partly signed download contains, to avoid exposing a party's data
  before the document is complete:
  - The downloader's own block: their saved fields and signature if they
    have signed; if not, the block reads "Se completează de <ROL>" as on the
    signing page (fields typed in the form but not submitted are not used).
  - Another party's block: if they have signed, only their name and "semnat
    la <dată>" with the signature image; their other fields (address, phone,
    email, birthdate), IP and user agent are left out. If they have not
    signed, "Se completează de <ROL>".
  - Full fields and the full evidence (IPs, user agents, hashes) appear only
    when the document is complete, as today.
- Cancelled documents stay as today: the link returns "Document anulat" and
  nothing can be downloaded from it; Vlad still has it in the admin.
- The signing page shows a download button in every state after loading:
  before signing, after signing while waiting for others, and complete.
- The PDF shows its state:
  - On every page, while not all have signed: a visible header line
    "ÎN CURS DE SEMNARE – nu este documentul final" in red.
  - The evidence section lists each signer with "semnat la <dată>" or
    "nesemnat încă".
  - When complete, no mark, and the evidence states the document hash as today.
- For a `contract_proprietar`, the downloaded PDF is the original file's pages
  (copied with pdf-lib, unchanged) followed by our signature and evidence
  pages; the mark appears on our pages and as a small stamp on each original
  page's top margin while incomplete. The browser fetches the original via
  `GET /sign/:token/file` (signer) or `GET /admin/files?key=…` (admin), checks
  its SHA-256 against `file_sha256`, and refuses to build the PDF on mismatch.
- The document hash (`document_sha256`) is still computed only when complete,
  as today.

### Delete and export

- Deleting a document already sweeps `signatures/<docId>/`; it must also
  sweep `contracts/<docId>/`.
- The export ZIP includes the original PDF of each contract.
- The privacy page and the retention text cover uploaded contracts (wording
  to be approved by the agency together with the pending items).

### Errors (Romanian messages, shown where they happen)

- Upload: not a PDF, over 5 MB, broken/encrypted PDF, R2 hash mismatch
  (`fisier_corupt`), file already locked (`fisier_blocat`).
- Signing page: file not uploaded yet (`fisier_lipsa`), file fails its hash
  check in the browser ("Fișierul nu corespunde, scrie-i lui Vlad").

## Decided by Rares

- Upload the PDF; Vlad and the owner both sign.
- Vlad signs from the admin.
- Download available on the signing page at every stage, for every
  document type.
- Uploaded contracts may contain the owner's CNP and ID series (Vlad's own
  wording). This is an exception to the base design's "no CNP stored"
  anti-goal: the PDF is stored in R2, served to the document's signers and
  included in the export. The privacy page and retention text must say so;
  the agency approves that wording before contracts are used for real.

## My calls (correct any)

- 5 MB limit; owner fields = the sale reservation's owner fields.
- Partly signed PDFs carry the red "ÎN CURS DE SEMNARE" mark and per-signer
  status in the evidence.
- The file is fixed at creation; a wrong upload means cancel and recreate
  (simpler and race-free; the builder check showed a replace step would
  conflict with the hash baked into the text).
- A partly signed download shows other parties only by name, signature and
  date; their other data and the evidence appear only when complete.
- Cancelled documents cannot be downloaded from the signer's link.
- The PDF opens in the phone's own viewer, not inside our page.
- R2 verifies the file hash, so the Worker never hashes 5 MB.

## Left to the builder

- Exact layout of the agency signer block and the in-progress mark.
- Component split in the admin and signing UI, following existing patterns.
- Confirm with a worker test that `R2.put(key, body, { sha256 })` rejects a
  body whose hash differs (the option exists in `R2PutOptions`; the rejection
  behaviour is from Cloudflare's docs and must be proven before relying on it).
  If it does not reject, hash in the Worker with `crypto.DigestStream` and
  measure CPU against the 10 ms limit.
- Test design, following the existing suites (unit tests for pure parts,
  worker tests with the vitest plugin; the migration tested on a copy with
  rows in it).

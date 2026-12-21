# Contract de închiriere Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vlad creates a rental contract with a computed payment clause, signed by owner and tenant on the phone.

**Architecture:** A new template `contract_inchiriere@1` on the existing hash and render code. A pure function turns rent, guarantee months and the last-month choice into deal fields. Migration `0003` widens the `documents.kind` CHECK.

**Tech Stack:** Next.js static export, TypeScript, zod, vitest, Cloudflare Worker, D1.

**Spec:** `docs/superpowers/specs/2026-12-21-contract-inchiriere-design.md`

## Global Constraints

- Existing templates' canonical text does not change (pinned hashes stay green). `0001` and `0002` are not edited.
- Nothing runs with `--remote` and nothing is deployed from this branch.
- UI text is Romanian with diacritics; the contract text stays as in the Word file.

## Review Focus

- Rent from the portfolio reads "1.200": it is 1200 euros, not 1.2 (Task 1).
- Rent typed as "800,50", "800 Euro", "0" or empty: a clear message, no document (Task 1, 3).
- Switching type after filling fields: no field of another type is sent (Task 3).
- The migration runs with rows in every table: every row and link survives (Task 2).
- A computed clause over 300 characters is accepted (Task 1).

### Task 1: Payment clause, template, schema

**Files:** create `src/lib/documente/chirie.ts`, `chirie.test.ts`, `templates/contract-inchiriere.ts`; modify `types.ts`, `index.ts`, `schema.ts` and their tests.

**Interfaces:** produces `inLitere(n: number): string` (1 to 999999), `parseEuro(s: string): number | null`, `plataLaSemnare({ chirie: string; luniGarantie: number; ultimaLuna: boolean }): { chirie, chirieLitere, plataLaSemnare, total } | null`.

- [ ] Tests: 800 with 1 / 2 / 1+last month gives totals 1600 / 2400 / 2400; without the last month the clause does not mention it; `inLitere(1600)` is "una mie sase sute", as in the Word file
- [ ] Implement, run `npm test`, commit

### Task 2: Migration and Worker

**Files:** create `worker/migrations/0003_contract_inchiriere.sql`; modify `worker/src/routes/admin-documents.ts`, `worker/test/sign.test.ts`, `worker/README.md`.

- [ ] Test: create a rental contract, both parties sign, status `semnat` with a hash; a contract without rent is refused with 400
- [ ] Implement, run the Worker tests, check the migration on seeded rows, commit

### Task 3: Admin form, signing page, privacy page

**Files:** modify `src/components/admin/{state.ts,AdminHome.tsx,NewDocumentForm.tsx,whatsapp.ts}`, `src/lib/semnare-pagini.ts`, `scripts/build-og.mjs`, `src/app/confidentialitate/page.tsx`; create `public/og-semneaza-contract-inchiriere.jpg`.

- [ ] Tests: rentals offered in the picker, rent pre-filled, WhatsApp text and page slug, privacy text
- [ ] Implement, run all checks, preview at phone and desktop width, commit

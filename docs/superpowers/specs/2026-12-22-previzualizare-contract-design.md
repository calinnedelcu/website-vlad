# Contract preview on the signing pages

Date: 2026-12-22. Owner: Rares. Changes one decision in
`2026-12-15-contract-proprietar-design.md`: the uploaded PDF now also shows
inside our page. The link that opens it in the phone's viewer stays.

## Why

The owner's signing page only linked to the contract. The scrolling box
further down holds our short signing text and is easy to mistake for the
contract. The owner should be able to read the whole contract before signing.

## Design

- The owner's signing page and "Semnează ca agenție" in the admin show every
  page, one under another, in a box up to 70% of the screen height.
- The file is checked against `fileSha256` before it is shown.
- Pages are drawn only near the visible part of the box and dropped after,
  so a long contract fits in a phone's memory.
- If the preview fails, a message says so. The link and signing still work.
- "Am citit contractul" works as before, with no forced scroll to the end.
- The signed text, the Worker and the database do not change.

## Approaches

- **pdf.js (chosen).** One new dependency, loaded only when there is a
  contract to show.
- **The PDF in an iframe.** No dependency, but Android Chrome does not show
  PDFs in a page, and iPhones usually show only the first page.

`scripts/copy-pdfjs.mjs` copies the pdf.js worker and decoders to
`public/pdfjs/<version>/` before `dev` and `build`. Without the decoders,
scanned pages (JBIG2, JPEG 2000) can come out blank with no error.

# Admin: new layout

Date: 2026-12-24. Owner: Rares, who picked this over a lighter restyle that
kept the eight tabs.

## Why

The admin had the public menu and a large gap above it, eight equal tabs that
hid what needs Vlad, and "Șterge" as visible as the main button.

## Design

- **Home.** "De făcut": contracts where only the agency's signature is missing,
  then new requests. "Aștepți răspuns": other open documents, then paper
  requests that are not complete. Below, all documents with filters and search.
- **Signature lines.** One line per signer: inked when signed, dashed when not.
  The ink is one drawing for everybody, never the person's signature.
- **Document page.** Property photo, signature lines, one main button (fixed at
  the bottom on phones), data folded, cancel and delete under "Mai multe".
- **Shell.** The public header and footer do not show under `/admin`.
- The forms and the login take the same style. Fonts and colours stay.

## Limits

- Site only: the Worker, the database and the signed texts do not change.
- The lists carry no link expiry and no "file missing" flag, so those show only
  on the document's page. Paper requests carry no property slug, so they get a
  plain square instead of a photo, like properties typed by hand.

## Going back

Everything is in one pull request. Reverting it brings the old admin back; no
data depends on it.

# Firm purchase offer (ofertă fermă de cumpărare)

Date: 2026-12-29. Owner: Rares. User: Vlad Nedelcu. Builds on `2026-12-12-admin-semnare-design.md`.

## Why

Buyers fill in the agency's offer form (`Oferta ferma de cumparare TE.docx`) by hand. Rares asked for it on the site, with the buyer filling in everything.

## Design

- A new document type, `oferta_cumparare`, with one signer, the buyer. It has its own admin tab, signing page and WhatsApp card.
- Vlad picks a property for sale (or types its title) and sends the link. He fills in nothing else.
- The buyer types the name, address, price, currency, payment method, loan details, deadline in days, included goods, mentions and arguments, sees the finished text and signs. The page names the property Vlad picked.
- The terms are signer fields, so the existing hash, signature and download cover them with no new storage or route.
- Name, address, price, currency, payment method and deadline are required. An empty optional field is printed as "nu este cazul", so a signed offer has no blank.
- "Data de azi" is the day of signing, set by the page. The Worker accepts it within a day of its own date.
- The live database needs migration `0006`.

## Differences from the paper form (to be approved by the agency)

1. Missing diacritics are added. The clauses are otherwise word for word.
2. The instructions in brackets (clauses 2 and 6) are shown next to the fields, not printed in the offer.
3. The form's repeated signature line is replaced by one signature at the end, labelled "CLIENT" like the other documents.
4. A couple can write both names, but only one person signs.

No CNP or ID is asked for, because the paper form does not have them.

## Approaches considered

- **Vlad fills in the terms in the admin:** smallest change, but Vlad types what the buyer dictates.
- **The buyer fills in everything from the link:** Rares chose this.
- **A public page where anyone sends an offer:** needs spam protection and a review step; not asked for.

# Rental contract (contract de închiriere)

Date: 2026-12-21. Owner: Rares. User: Vlad Nedelcu. Builds on `2026-12-12-admin-semnare-design.md`.

## Why

The site signs rental reservations, but the rental contract itself is still filled in by hand in Word. Vlad wants to type the rent and the other data, and send the contract to be signed on the phone. What the tenant pays at signing differs from one contract to the next: the first month, one or more months of guarantee, and sometimes the last month in advance.

## Design

- A new document type, `contract_inchiriere`, with its own admin tab, signing page and WhatsApp card. The owner and the tenant each get a link, as for the rental reservation, and fill in the same fields.
- The text is the agency's Word file (`Contract_inchiriere_universal.docx`), word for word, without diacritics as in the original. The values typed into that file (800 Euro, 12 months, the 15th, 2 persons) become fields.
- Vlad types the monthly rent in whole euros, picks 1 to 6 months of guarantee, and ticks "Ultima lună plătită în avans" when it applies. The form shows the total and writes clause 3.2 from these choices. The clause is stored as a document field, so the hashing code does not change.
- Every field is required except the contract number: a signed contract with an empty rent or date is worse than an error in the form.
- The live database needs migration `0003`, because the list of document types is a `CHECK` on `documents`.

## Changes to the agency's text (to be approved by the agency)

1. Clause 3.2 states how many months of rent the guarantee equals. When the last month is prepaid, it adds that the sum pays only the last month's rent and is not part of the guarantee.
2. ID issue date and issuer are left out: the site asks for CNP and ID series and number, as in the reservations.
3. The address is one field instead of seven blanks, and "apartamentului nr." becomes "imobilului", so the contract also fits a house or an office.
4. "Prezentul contract contine 7 file" is dropped; the PDF has its own page count.

Not settled by the text: what happens to a prepaid last month if the tenant leaves early. The agency decides.

## Approaches considered

- **Extra fields on the rental reservation:** no migration, but that is a different contract with other clauses.
- **Uploading the filled Word file as PDF, like the owner contract:** exact layout, but Vlad would still fill it in by hand.
- **A template with computed payment clause (chosen by Rares).**

## Non-goals

The photo and inventory annexes named in 1.1 and 2.1 stay outside the site. Document collection is a separate project, next.

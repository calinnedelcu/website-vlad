# Owner representation contract (contract de reprezentare)

Date: 2026-12-22. Owner: Rares. User: Vlad Nedelcu. Builds on `2026-12-15-contract-proprietar-design.md` and `2026-12-21-contract-inchiriere-design.md`.

## Why

The owner contract is an uploaded PDF, so Vlad types the property data in Word each time. Rares asked for the same flow as the other documents: Vlad enters the property data in the admin, then sends the link.

## Design

- A new document type, `contract_reprezentare`, with its own admin tab, signing page and WhatsApp card. The owner gets the link; the agency signs from the admin, as on the uploaded contract. `contract_proprietar` stays, for contracts with other text.
- The text is the agency's draft (`draft contract reprezentare.docx`), word for word, typos included. Its blanks are fields.
- Picking a property fills in the contract type, price, property type and a description from its specs. Vlad can change each and types the rest: exact address, land registry and cadastral numbers, defects, fixed commission. Changing the property clears everything except the contract's number and date and the agency's bank account, so nothing about the old property or its owner stays.
- Every field is required except the contract number. Fields that often do not apply start as "nu este cazul", so a signed contract has no empty blank. The beneficial owner (4.4) starts empty, because Vlad has to state who it is.
- The owner sees the agency's details and bank account before signing; only the agent's name is added when the agency signs.
- The owner fills in their own data and answers the two GDPR questions. Neither has a preselected answer, and "Nu" does not block signing.
- The live database needs migration `0005`.

## Differences from the draft (to be approved by the agency)

1. The owner's line also asks for the ID series and number and the citizenship, as on the site's other contracts. The draft's own GDPR paragraph lists the ID among the collected data.
2. The second owner ("Împreună cu/pentru") is one line that Vlad types. That person does not sign on the site.
3. The property type is written out instead of ticked, and each GDPR answer is printed under its question.
4. The agent's e-mail and the GDPR contact (`trimbitasu@gmail.com`, 0730.928.310) come from the site. The draft leaves them blank. The bank account is a field that starts as "cel indicat pe factură".
5. The letterhead and the "(Client) (Agenție)" line on each page are left out; the PDF has its own header, and the signatures are at the end.
6. The page and the PDF are titled "Contract de reprezentare exclusivă". The heading inside the text stays "CONTRACT DE INTERMEDIERE IMOBILIARA".
7. The agent's name is the one typed when signing for the agency ("Vlad Nedelcu" by default; the draft has "Nedelcu Vlad").
8. The owner's capacity and the contract type each appear twice in the draft. Vlad types them once.

## Problems in the draft, left as they are

- Part II goes from 4.5 to 4.7.
- Annex 2 is only a heading.
- Part I, 3.2 sends to "art. 3.5 din Partea II" for force majeure, which is in 2.5.
- Part II, 2.6 sends to "art. 2.7 din Partea I" for the meaning of transaction, which is in 3.1.
- The marketing purpose is in the same consent as performing the contract.

## Approaches considered

- **A data page added to the uploaded PDF:** works with any contract, but Vlad still writes the contract in Word.
- **Fields on the site, with the draft's text:** one form and no Word file. Rares chose this.

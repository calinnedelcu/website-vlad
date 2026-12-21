# Documente primite: design

Vlad needs the seller's papers in one place. Today they arrive on WhatsApp, mixed with everything else. He picks a property in the admin, sends one link, and the owner uploads the papers from the phone. It also works for a rental.

## What Vlad does

1. In the admin tab "Documente primite" he presses "Cere documente", picks the property and, optionally, types the person's name and phone.
2. The list of papers comes filled in from the property (sale or rental). It is a text box with one paper per line, so he can change it.
3. He gets a link with a WhatsApp button, shown once. A new link can be made at any time; it cancels the old one.
4. On the request's page he sees each paper as received or missing. He downloads files, deletes one, or deletes the whole request.

Default list for a sale: act de proprietate, extras de carte funciară, documentație cadastrală, certificat de performanță energetică, certificat de atestare fiscală, adeverință de la asociația de proprietari, ultimele chitanțe la utilități și întreținere, poliță PAD, act de identitate. For a rental: act de proprietate, certificat de performanță energetică, ultimele chitanțe la utilități și întreținere, poliță PAD, act de identitate.

## What the owner sees

`/trimite-acte/?t=<token>`: the property, the list, and an "Adaugă" button at each paper that opens the phone's own picker. Several files can go to one paper. The page shows what arrived and lets the owner remove a file sent by mistake. The link works for 30 days and can be reopened.

## Storage and limits

- Migration `0004`: two new tables, `collections` and `collection_files`. No existing table changes.
- Files go to R2 under `uploads/<collection>/<file>`. The bucket stays private.
- PDF, JPEG and PNG only, decided by the first bytes, never by the name or the declared type. An iPhone should turn a HEIC photo into JPEG because the page asks for JPEG; the check on a real iPhone is in the runbook.
- 15 MB a file, 40 files and 200 MB a request, 100 uploads an hour a request. The Worker checks all of them; the count and total are part of the INSERT, so two uploads at once cannot pass the limit.
- The file's original name is not sent or stored, because it often holds a person's name. Downloads are named after the paper: `Act de proprietate 1.pdf`.
- The token is stored only as a hash, like the signing links. The link never gives a file back: it can list, add and remove.
- The admin downloads with its session. Files are served as attachments with `nosniff`, so an uploaded file never opens inside the admin.
- Deleting a request removes the rows, then the files, and can be repeated.

## Approaches

- **Own tables (this one).** No rebuild of the live tables, and nothing can break the signing flow.
- **A sixth document kind.** Reuses the list and links, but a request for papers has no template, text or signature, and needs another rebuild of `documents`.
- **Google Drive link.** No code, but Vlad manages folders and permissions by hand, and the owner needs to understand Drive.

## Not proven yet

- iPhone and Android photos, on real phones.
- Files over 10 MB on Cloudflare. The upload goes straight to R2 and the Worker reads back only the first 8 bytes, because the free plan gives 10 ms of CPU a request; the local simulator does not enforce that limit.

## For Rares to check

- The default lists ask every owner for a photo of the ID, with a notice on the page and no consent box.
- Nothing deletes files by itself when the retention period ends; Vlad deletes the request.
- The limits, the 30 days and the two lists above.
- Privacy page: the papers are used to check and prepare the sale or rental, on art. 6(1)(b), plus Law 129/2019 (lit. c) for sales; kept 5 years after the transaction ends, as for reservations; 6 months if no transaction follows.
- Uploaded papers are not in the admin's Export ZIP, which would grow by up to 200 MB a request. They stay in R2 and are downloaded from the request's page.

#!/usr/bin/env bash
# Applies 0001, fills every table with real-shaped rows, applies 0002 through `migrations apply`
# (the path the remote apply takes) and checks that every row and link survived unchanged.
# Local only: a scratch --persist-to dir, removed at the end. Run from anywhere: bash worker/scripts/check-migration-0002.sh
set -euo pipefail

cd "$(dirname "$0")/.."
WORKER="$(pwd)"
SCRATCH="$(mktemp -d "${TMPDIR:-/tmp}/check-0002.XXXXXX")"
trap 'rm -rf "$SCRATCH"' EXIT
export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false

mkdir -p "$SCRATCH/migrations"
cp "$WORKER/migrations/0001_init.sql" "$SCRATCH/migrations/"
cat > "$SCRATCH/wrangler.toml" <<'EOF'
name = "check-0002"
compatibility_date = "2026-12-12"
[[d1_databases]]
binding = "DB"
database_name = "vlad-semnare"
database_id = "00000000-0000-0000-0000-000000000000"
migrations_dir = "migrations"
EOF

wr() { "$WORKER/node_modules/.bin/wrangler" "$@" -c "$SCRATCH/wrangler.toml" --persist-to "$SCRATCH/state" < /dev/null; }
apply() { wr d1 migrations apply vlad-semnare --local > "$SCRATCH/apply.log" 2>&1 || { cat "$SCRATCH/apply.log"; exit 1; }; }
# Prints only the result rows of a query, as JSON (wrangler's meta carries timings).
q() {
  wr d1 execute vlad-semnare --local --json --command "$1" |
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.stringify(JSON.parse(s).flatMap(r=>r.results),null,1)))'
}
dump() {
  for t in requests documents signers events; do echo "== $t"; q "SELECT * FROM $t ORDER BY id"; done
  echo "== signers by rowid"; q "SELECT id FROM signers ORDER BY rowid"
  echo "== documents by rowid"; q "SELECT id FROM documents ORDER BY rowid"
}

echo "1. apply 0001"
apply

echo "2. insert rows"
cat > "$SCRATCH/seed.sql" <<'EOF'
INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, message, consent_at, ip, status) VALUES
  ('req-a', '2026-12-01T10:00:00.000Z', 'apt-2', 'Apartament 2 camere', 'rezervare', 'Ion Popescu', '+40 722 123 456', 'ion@example.com', 'Bună ziua', '2026-12-01T10:00:00.000Z', '192.0.2.1', 'nou'),
  ('req-b', '2026-12-02T10:00:00.000Z', 'casa-1', 'Casă', 'vizionare', 'Ana Pop', '0733000111', 'ana@example.com', NULL, '2026-12-02T10:00:00.000Z', NULL, 'respins');
INSERT INTO documents (id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version, document_sha256, cancelled_at) VALUES
  ('doc-z-fisa', '2026-12-03T10:00:00.000Z', 'fisa_vizionare', NULL, NULL, 'Casă', '{}', 'trimis', 'fisa_vizionare@1', NULL, NULL),
  ('doc-b-vanz', '2026-12-04T10:00:00.000Z', 'rezervare_vanzare', 'req-a', 'apt-2', 'Apartament 2 camere', '{"pret":"100000 EUR"}', 'partial', 'rezervare_vanzare@3', NULL, NULL),
  ('doc-m-inch', '2026-12-05T10:00:00.000Z', 'rezervare_inchiriere', NULL, 'apt-9', 'Garsonieră', '{"chirie":"400 EUR"}', 'semnat', 'rezervare_inchiriere@1', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', NULL),
  ('doc-a-anul', '2026-12-06T10:00:00.000Z', 'rezervare_vanzare', NULL, NULL, 'Teren', '{}', 'anulat', 'rezervare_vanzare@2', NULL, '2026-12-07T10:00:00.000Z');
UPDATE requests SET document_id = 'doc-b-vanz', status = 'preluat' WHERE id = 'req-a';
INSERT INTO signers (id, document_id, role, token_hash, expires_at, fields, state, consent_at, signed_at, signature_key, ip, user_agent, text_sha256) VALUES
  ('s-9', 'doc-z-fisa', 'client', 'h1', '2026-12-10T10:00:00.000Z', '{}', 'unused', NULL, NULL, NULL, NULL, NULL, NULL),
  ('s-1', 'doc-b-vanz', 'client', 'h2', '2026-12-11T10:00:00.000Z', '{"nume":"Ion Popescu"}', 'signed', '2026-12-04T11:00:00.000Z', '2026-12-04T11:01:00.000Z', 'signatures/doc-b-vanz/client.png', '192.0.2.7', 'Mozilla/5.0', 'abc'),
  ('s-5', 'doc-b-vanz', 'proprietar', 'h3', '2026-12-11T10:00:00.000Z', '{"nume":"Maria Ionescu"}', 'unused', NULL, NULL, NULL, NULL, NULL, NULL),
  ('s-2', 'doc-m-inch', 'client', 'h4', '2026-12-12T10:00:00.000Z', '{"nume":"Dan"}', 'signed', '2026-12-05T11:00:00.000Z', '2026-12-05T11:01:00.000Z', 'signatures/doc-m-inch/client.png', '192.0.2.8', 'Safari', 'def'),
  ('s-0', 'doc-m-inch', 'proprietar', 'h5', '2026-12-12T10:00:00.000Z', '{"nume":"Ioana"}', 'signed', '2026-12-05T12:00:00.000Z', '2026-12-05T12:01:00.000Z', 'signatures/doc-m-inch/proprietar.png', '192.0.2.9', 'Chrome', 'ghi'),
  ('s-7', 'doc-a-anul', 'client', 'h6', '2026-12-13T10:00:00.000Z', '{}', 'unused', NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO events (request_id, type, at, meta) VALUES ('req-a', 'request_received', '2026-12-01T10:00:00.000Z', NULL);
INSERT INTO events (document_id, type, at, meta) VALUES ('doc-b-vanz', 'created', '2026-12-04T10:00:00.000Z', '{"kind":"rezervare_vanzare","requestId":"req-a"}');
INSERT INTO events (request_id, type, at, meta) VALUES ('req-a', 'request_updated', '2026-12-04T10:00:00.000Z', '{"status":"preluat","documentId":"doc-b-vanz"}');
INSERT INTO events (document_id, signer_id, type, at, meta) VALUES ('doc-b-vanz', 's-1', 'link_opened', '2026-12-04T10:30:00.000Z', NULL);
INSERT INTO events (document_id, signer_id, type, at, meta) VALUES ('doc-b-vanz', 's-1', 'signed', '2026-12-04T11:01:00.000Z', NULL);
INSERT INTO events (document_id, signer_id, type, at, meta) VALUES ('doc-m-inch', 's-0', 'link_regenerated', '2026-12-05T11:30:00.000Z', NULL);
INSERT INTO events (document_id, type, at, meta) VALUES ('doc-a-anul', 'cancelled', '2026-12-07T10:00:00.000Z', NULL);
INSERT INTO events (type, at, meta) VALUES ('deleted', '2026-12-08T10:00:00.000Z', '{"documentId":"gone"}');
INSERT INTO events (request_id, type, at, meta) VALUES ('req-b', 'request_updated', '2026-12-09T10:00:00.000Z', '{"status":"respins"}');
INSERT INTO events (type, at) VALUES ('deleted', '2026-12-10T10:00:00.000Z');
-- The newest event is deleted, so the AUTOINCREMENT counter is above max(id), as on a live database.
DELETE FROM events WHERE id = (SELECT MAX(id) FROM events);
EOF
wr d1 execute vlad-semnare --local --file "$SCRATCH/seed.sql" > "$SCRATCH/seed.log" 2>&1 || { cat "$SCRATCH/seed.log"; exit 1; }

echo "3. dump before"
dump > "$SCRATCH/before.json"
q "SELECT name, sql FROM sqlite_master WHERE type = 'index' ORDER BY name" > "$SCRATCH/indexes-before.json"
q "SELECT seq FROM sqlite_sequence WHERE name = 'events'" > "$SCRATCH/seq-before.json"

echo "4. apply 0002"
cp "$WORKER/migrations/0002_contract_proprietar.sql" "$SCRATCH/migrations/"
apply

echo "5. dump after and compare"
dump | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
  // Drop the new documents.file_key key (NULL for every old row) so the dump compares with the old one.
  process.stdout.write(s.replace(/,\n\s*"file_key": null(?=\n)/g, ""))})' > "$SCRATCH/after.json"
q "SELECT name, sql FROM sqlite_master WHERE type = 'index' ORDER BY name" > "$SCRATCH/indexes-after.json"
q "SELECT seq FROM sqlite_sequence WHERE name = 'events'" > "$SCRATCH/seq-after.json"

fail=0
echo "-- rows (diff before after):"; diff "$SCRATCH/before.json" "$SCRATCH/after.json" || fail=1
echo "-- indexes, names and definitions (diff before after):"; diff "$SCRATCH/indexes-before.json" "$SCRATCH/indexes-after.json" || fail=1
echo "-- events sequence (diff before after):"; diff "$SCRATCH/seq-before.json" "$SCRATCH/seq-after.json" || fail=1
fk="$(q "PRAGMA foreign_key_check")"
echo "-- foreign_key_check: $fk"; [ "$fk" = "[]" ] || fail=1
echo "-- documents.file_key present:"; q "SELECT name FROM pragma_table_info('documents') WHERE name = 'file_key'"
q "INSERT INTO events (type, at) VALUES ('file_uploaded', '2026-12-15T00:00:00.000Z') RETURNING id, type" || fail=1
echo "-- rows: $(grep -c '"id"' "$SCRATCH/before.json") id fields compared"

[ "$fail" = 0 ] && echo "OK: every row and link survived" || { echo "FAILED"; exit 1; }

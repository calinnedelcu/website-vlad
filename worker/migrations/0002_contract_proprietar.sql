-- Contract proprietar: kind 'contract_proprietar', role 'agentie', event 'file_uploaded', documents.file_key.
-- SQLite cannot alter a CHECK, so the three tables are rebuilt. Every other column, default,
-- REFERENCES clause and index is as in 0001.
--
-- Why rows go through a holding table instead of "create <t>_new, copy, drop <t>, rename":
-- D1 always enforces foreign keys. Dropping a parent table deletes its rows, which leaves every
-- child row (requests, signers, events) as a deferred violation. A rename never clears that count,
-- so the commit fails. Inserting the rows back into a table named <t> does clear it.
-- Renaming the original out of the way is no option either: that rewrites the children's REFERENCES.
-- Rows are copied in rowid order, so reads that ORDER BY rowid keep their order.

PRAGMA defer_foreign_keys = ON;

CREATE TABLE hold_documents AS SELECT * FROM documents ORDER BY rowid;
DROP TABLE documents;
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('fisa_vizionare', 'rezervare_vanzare', 'rezervare_inchiriere', 'contract_proprietar')),
  request_id TEXT REFERENCES requests(id),
  property_slug TEXT,
  property_title TEXT NOT NULL,
  deal_fields TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('trimis', 'partial', 'semnat', 'anulat')),
  template_version TEXT NOT NULL,
  document_sha256 TEXT,
  cancelled_at TEXT,
  file_key TEXT
);
INSERT INTO documents (id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version, document_sha256, cancelled_at)
  SELECT id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version, document_sha256, cancelled_at
  FROM hold_documents ORDER BY rowid;
DROP TABLE hold_documents;
CREATE INDEX idx_documents_created_at ON documents(created_at);
CREATE INDEX idx_documents_request_id ON documents(request_id);

CREATE TABLE hold_signers AS SELECT * FROM signers ORDER BY rowid;
DROP TABLE signers;
CREATE TABLE signers (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id),
  role TEXT NOT NULL CHECK (role IN ('client', 'proprietar', 'agentie')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  fields TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'unused' CHECK (state IN ('unused', 'signed')),
  consent_at TEXT,
  signed_at TEXT,
  signature_key TEXT,
  ip TEXT,
  user_agent TEXT,
  text_sha256 TEXT
);
INSERT INTO signers (id, document_id, role, token_hash, expires_at, fields, state, consent_at, signed_at, signature_key, ip, user_agent, text_sha256)
  SELECT id, document_id, role, token_hash, expires_at, fields, state, consent_at, signed_at, signature_key, ip, user_agent, text_sha256
  FROM hold_signers ORDER BY rowid;
DROP TABLE hold_signers;
CREATE INDEX idx_signers_document_id ON signers(document_id);

-- The AUTOINCREMENT counter goes with the dropped table; it is put back below so ids of deleted events are never reused.
CREATE TABLE hold_events_seq AS SELECT seq FROM sqlite_sequence WHERE name = 'events';
CREATE TABLE hold_events AS SELECT * FROM events ORDER BY id;
DROP TABLE events;
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT REFERENCES documents(id),
  request_id TEXT REFERENCES requests(id),
  signer_id TEXT REFERENCES signers(id),
  type TEXT NOT NULL CHECK (type IN ('request_received', 'created', 'link_opened', 'signed', 'cancelled', 'link_regenerated', 'deleted', 'request_updated', 'file_uploaded')),
  at TEXT NOT NULL,
  meta TEXT
);
INSERT INTO events (id, document_id, request_id, signer_id, type, at, meta)
  SELECT id, document_id, request_id, signer_id, type, at, meta
  FROM hold_events ORDER BY id;
UPDATE sqlite_sequence SET seq = (SELECT seq FROM hold_events_seq)
  WHERE name = 'events' AND EXISTS (SELECT 1 FROM hold_events_seq);
INSERT INTO sqlite_sequence (name, seq)
  SELECT 'events', seq FROM hold_events_seq WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'events');
DROP TABLE hold_events;
DROP TABLE hold_events_seq;
CREATE INDEX idx_events_document_id ON events(document_id);
CREATE INDEX idx_events_request_id ON events(request_id);
CREATE INDEX idx_events_signer_id ON events(signer_id);

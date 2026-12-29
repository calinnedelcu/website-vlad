-- Oferta ferma de cumparare: kind 'oferta_cumparare'. Only the CHECK on documents.kind changes.
-- The rows go through a holding table and back into a table named `documents` for the reasons in 0002.

PRAGMA defer_foreign_keys = ON;

CREATE TABLE hold_documents AS SELECT * FROM documents ORDER BY rowid;
DROP TABLE documents;
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('fisa_vizionare', 'rezervare_vanzare', 'rezervare_inchiriere', 'contract_proprietar', 'contract_inchiriere', 'contract_reprezentare', 'oferta_cumparare')),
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
INSERT INTO documents (id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version, document_sha256, cancelled_at, file_key)
  SELECT id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version, document_sha256, cancelled_at, file_key
  FROM hold_documents ORDER BY rowid;
DROP TABLE hold_documents;
CREATE INDEX idx_documents_created_at ON documents(created_at);
CREATE INDEX idx_documents_request_id ON documents(request_id);

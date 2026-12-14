-- Timestamps are ISO-8601 UTC strings; JSON columns are TEXT.

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('fisa_vizionare', 'rezervare_vanzare', 'rezervare_inchiriere')),
  request_id TEXT REFERENCES requests(id),
  property_slug TEXT,
  property_title TEXT NOT NULL,
  deal_fields TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('trimis', 'partial', 'semnat', 'anulat')),
  template_version TEXT NOT NULL,
  document_sha256 TEXT,
  cancelled_at TEXT
);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  property_slug TEXT NOT NULL,
  property_title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('vizionare', 'rezervare')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT,
  consent_at TEXT NOT NULL,
  ip TEXT,
  status TEXT NOT NULL DEFAULT 'nou' CHECK (status IN ('nou', 'preluat', 'respins')),
  document_id TEXT REFERENCES documents(id)
);

CREATE TABLE signers (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id),
  role TEXT NOT NULL CHECK (role IN ('client', 'proprietar')),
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

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT REFERENCES documents(id),
  request_id TEXT REFERENCES requests(id),
  signer_id TEXT REFERENCES signers(id),
  type TEXT NOT NULL CHECK (type IN ('request_received', 'created', 'link_opened', 'signed', 'cancelled', 'link_regenerated', 'deleted', 'request_updated')),
  at TEXT NOT NULL,
  meta TEXT
);

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX idx_requests_created_at ON requests(created_at);
CREATE INDEX idx_requests_document_id ON requests(document_id);
CREATE INDEX idx_documents_created_at ON documents(created_at);
CREATE INDEX idx_documents_request_id ON documents(request_id);
CREATE INDEX idx_signers_document_id ON signers(document_id);
CREATE INDEX idx_events_document_id ON events(document_id);
CREATE INDEX idx_events_request_id ON events(request_id);
CREATE INDEX idx_events_signer_id ON events(signer_id);

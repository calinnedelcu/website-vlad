-- Documente primite: a request for papers and the files uploaded through its link. No existing table changes.

CREATE TABLE collections (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  property_slug TEXT,
  property_title TEXT NOT NULL,
  person_name TEXT,
  phone TEXT,
  items TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL
);

-- The object is in R2 at uploads/<collection_id>/<id>.
CREATE TABLE collection_files (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES collections(id),
  item INTEGER NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  uploaded_at TEXT NOT NULL
);

CREATE INDEX idx_collections_created_at ON collections(created_at);
CREATE INDEX idx_collection_files_collection_id ON collection_files(collection_id);

ALTER TABLE docs ADD COLUMN managed_key TEXT;
ALTER TABLE docs ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE docs ADD COLUMN checked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE docs ADD COLUMN etag TEXT;
ALTER TABLE docs ADD COLUMN modified TEXT;
ALTER TABLE docs ADD COLUMN content_hash TEXT;
ALTER TABLE docs ADD COLUMN write_id TEXT;
ALTER TABLE docs ADD COLUMN feature_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE docs ADD COLUMN title_len INTEGER NOT NULL DEFAULT 0;
ALTER TABLE docs ADD COLUMN body_len INTEGER NOT NULL DEFAULT 0;
ALTER TABLE docs ADD COLUMN script TEXT NOT NULL DEFAULT 'pending';
CREATE INDEX script_scope ON docs(owner,script);
CREATE UNIQUE INDEX managed_identity ON docs(owner,managed_key);
CREATE INDEX feature_scope ON docs(owner,feature_version,title_len,body_len);
CREATE TABLE field_terms (
  doc INTEGER NOT NULL,
  term TEXT NOT NULL,
  owner TEXT NOT NULL,
  title_tf INTEGER NOT NULL,
  body_tf INTEGER NOT NULL,
  PRIMARY KEY(doc,term)
) WITHOUT ROWID;
CREATE INDEX term_lookup ON field_terms(owner,term,doc,title_tf,body_tf);
CREATE INDEX pending_write ON docs(owner,write_id) WHERE write_id IS NOT NULL;

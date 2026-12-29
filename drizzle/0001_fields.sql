ALTER TABLE docs ADD COLUMN managed_key TEXT;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN checked INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN etag TEXT;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN modified TEXT;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN content_hash TEXT;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN write_id TEXT;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN feature_version INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN title_len INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN body_len INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN script TEXT NOT NULL DEFAULT 'pending';
--> statement-breakpoint
CREATE INDEX script_scope ON docs(owner,script);
--> statement-breakpoint
CREATE UNIQUE INDEX managed_identity ON docs(owner,managed_key);
--> statement-breakpoint
CREATE INDEX feature_scope ON docs(owner,feature_version,title_len,body_len);
--> statement-breakpoint
CREATE TABLE field_terms (
  doc INTEGER NOT NULL,
  term TEXT NOT NULL,
  owner TEXT NOT NULL,
  title_tf INTEGER NOT NULL,
  body_tf INTEGER NOT NULL,
  PRIMARY KEY(doc,term)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX term_lookup ON field_terms(owner,term,doc,title_tf,body_tf);
--> statement-breakpoint
CREATE INDEX pending_write ON docs(owner,write_id) WHERE write_id IS NOT NULL;

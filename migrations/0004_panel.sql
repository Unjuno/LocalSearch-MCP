CREATE TABLE trial_docs(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT NOT NULL,title TEXT,body TEXT,source TEXT,stamp TEXT,digest TEXT,managed_key TEXT,revision INTEGER NOT NULL DEFAULT 1,checked INTEGER NOT NULL DEFAULT 0,etag TEXT,modified TEXT,content_hash TEXT,write_id TEXT,feature_version INTEGER DEFAULT 0,title_len INTEGER DEFAULT 0,body_len INTEGER DEFAULT 0,script TEXT DEFAULT 'pending',heading_mask INTEGER,facts TEXT,UNIQUE(owner,digest),UNIQUE(owner,managed_key));
--> statement-breakpoint
CREATE INDEX trial_write ON trial_docs(owner,write_id);
--> statement-breakpoint
CREATE TABLE trial_field_terms(doc INTEGER NOT NULL,term TEXT NOT NULL,owner TEXT NOT NULL,title_tf INTEGER NOT NULL,body_tf INTEGER NOT NULL,PRIMARY KEY(doc,term)) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX trial_term_lookup ON trial_field_terms(owner,term,doc);
--> statement-breakpoint
CREATE INDEX trial_role_lookup ON trial_field_terms(owner,term,doc) WHERE term GLOB '@role:*';
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts0 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts1 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts2 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts3 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts4 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint
CREATE VIRTUAL TABLE trial_fts5 USING fts5(title,body,tokenize='unicode61 remove_diacritics 0');

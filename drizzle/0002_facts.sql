ALTER TABLE docs ADD COLUMN heading_mask INTEGER;
--> statement-breakpoint
ALTER TABLE docs ADD COLUMN facts TEXT;
--> statement-breakpoint
CREATE INDEX role_lookup ON field_terms(owner,term,doc) WHERE term GLOB '@role:*';
--> statement-breakpoint
DROP INDEX term_lookup;
--> statement-breakpoint
CREATE INDEX term_lookup ON field_terms(owner,term,doc);

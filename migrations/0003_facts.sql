ALTER TABLE docs ADD COLUMN heading_mask INTEGER;
ALTER TABLE docs ADD COLUMN facts TEXT;
CREATE INDEX role_lookup ON field_terms(owner,term,doc) WHERE term GLOB '@role:*';
DROP INDEX term_lookup;
CREATE INDEX term_lookup ON field_terms(owner,term,doc);

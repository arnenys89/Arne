ALTER TABLE datawijsheid_datasets ADD COLUMN validation_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE datawijsheid_datasets ADD COLUMN validated_by TEXT REFERENCES users(id);
ALTER TABLE datawijsheid_datasets ADD COLUMN validated_at TEXT;

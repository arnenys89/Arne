PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO applications(id,name,description,url,icon,category,status,sort_order)
VALUES ('datawijsheid','Datawijsheid','Data-analyses, indicatoren, verbanden en kaarten op elk organisatieniveau','/datawijsheid','chart-no-axes-combined','Analyse','active',90);

CREATE TABLE IF NOT EXISTS datawijsheid_datasets (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 domain TEXT NOT NULL DEFAULT 'Algemeen',
 source_name TEXT NOT NULL DEFAULT '',
 period_label TEXT NOT NULL DEFAULT '',
 owner_unit_id TEXT NOT NULL REFERENCES organization_units(id),
 aggregation_level TEXT NOT NULL CHECK(aggregation_level IN ('locatie','school','schoolbestuur','koepel')),
 schema_json TEXT NOT NULL DEFAULT '[]',
 row_count INTEGER NOT NULL DEFAULT 0,
 quality_status TEXT NOT NULL DEFAULT 'pending' CHECK(quality_status IN ('pending','validated','rejected')),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_datawijsheid_datasets_owner ON datawijsheid_datasets(owner_unit_id,domain,period_label);

CREATE TABLE IF NOT EXISTS datawijsheid_rows (
 id TEXT PRIMARY KEY,
 dataset_id TEXT NOT NULL REFERENCES datawijsheid_datasets(id) ON DELETE CASCADE,
 organization_unit_id TEXT REFERENCES organization_units(id),
 period_key TEXT NOT NULL DEFAULT '',
 row_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_datawijsheid_rows_dataset ON datawijsheid_rows(dataset_id,organization_unit_id,period_key);

CREATE TABLE IF NOT EXISTS datawijsheid_analyses (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 definition_json TEXT NOT NULL,
 owner_unit_id TEXT NOT NULL REFERENCES organization_units(id),
 visibility TEXT NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','organization','higher_levels')),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

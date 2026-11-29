PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS datawijsheid_indicators (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT 'Algemeen',
  description TEXT NOT NULL DEFAULT '',
  definition TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  source_version TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL,
  population TEXT NOT NULL,
  period_type TEXT NOT NULL,
  organization_level TEXT NOT NULL CHECK(organization_level IN ('locatie','school','schoolbestuur','koepel','meerdere')),
  aggregation_rule TEXT NOT NULL CHECK(aggregation_rule IN ('sum','ratio','weighted_average','average','count','min','max','non_additive')),
  numerator_field TEXT NOT NULL DEFAULT '',
  denominator_field TEXT NOT NULL DEFAULT '',
  value_field TEXT NOT NULL DEFAULT '',
  weight_field TEXT NOT NULL DEFAULT '',
  dimensions_json TEXT NOT NULL DEFAULT '[]',
  privacy_rule TEXT NOT NULL,
  quality_status TEXT NOT NULL DEFAULT 'in_opbouw' CHECK(quality_status IN ('in_opbouw','voorlopig','gevalideerd','niet_beschikbaar','onderdrukt')),
  validation_json TEXT NOT NULL DEFAULT '{}',
  owner_unit_id TEXT NOT NULL REFERENCES organization_units(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL DEFAULT 'organization' CHECK(visibility IN ('private','organization','shared')),
  created_by TEXT NOT NULL REFERENCES users(id),
  validated_by TEXT REFERENCES users(id),
  validated_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_datawijsheid_indicators_scope
ON datawijsheid_indicators(owner_unit_id,domain,quality_status);

UPDATE roles
SET permissions_json='["data.read","data.import","data.manage"]'
WHERE id='datawijsheid-beheerder';

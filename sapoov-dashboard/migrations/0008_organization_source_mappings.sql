PRAGMA foreign_keys = ON;

-- Legacy scopes copied to a school-board level by migration 0006 are not trusted as
-- verified scope anchors. An administrator must explicitly reconfirm each grant.
ALTER TABLE user_application_access_scopes ADD COLUMN scope_verified INTEGER NOT NULL DEFAULT 0 CHECK(scope_verified IN (0,1));
ALTER TABLE user_application_role_scopes ADD COLUMN scope_verified INTEGER NOT NULL DEFAULT 0 CHECK(scope_verified IN (0,1));

-- Canonical source identifiers used to restrict upstream datasets to the
-- organization subtree a user is entitled to inspect.
CREATE TABLE IF NOT EXISTS organization_unit_source_ids (
  organization_unit_id TEXT NOT NULL REFERENCES organization_units(id) ON DELETE CASCADE,
  source_system TEXT NOT NULL CHECK(source_system IN ('agodi','dataloep','onderwijs')),
  source_id TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_unit_id,source_system,source_id),
  UNIQUE (source_system,source_id)
);
CREATE INDEX IF NOT EXISTS idx_org_source_ids_lookup
ON organization_unit_source_ids(source_system,active,organization_unit_id);

-- Do not infer school-level scope from the legacy board-level grants created
-- in migration 0006. Administrators must explicitly review and reassign those
-- grants to the correct school, board or umbrella anchor.

-- A user's institutional affiliation is separate from application permissions.
-- It defines the maximum organization boundary across every SAPOOV application.
CREATE TABLE IF NOT EXISTS user_organization_memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_unit_id TEXT NOT NULL REFERENCES organization_units(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  scope_verified INTEGER NOT NULL DEFAULT 0 CHECK(scope_verified IN (0,1)),
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,organization_unit_id)
);
CREATE INDEX IF NOT EXISTS idx_user_org_memberships_lookup
ON user_organization_memberships(user_id,enabled,scope_verified,organization_unit_id);

-- Default Datawijsheid roles. Read access and CSV import are separate permissions.
INSERT OR IGNORE INTO roles(id,application_id,name,description,permissions_json) VALUES
 ('datawijsheid-lezer','datawijsheid','Lezer','Gevalideerde indicatoren, bronnen en analyses raadplegen','["data.read"]'),
 ('datawijsheid-beheerder','datawijsheid','Databeheerder','Datawijsheid raadplegen en gecontroleerde datasets importeren','["data.read","data.import"]');

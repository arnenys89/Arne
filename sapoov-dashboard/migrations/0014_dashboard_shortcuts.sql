PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS dashboard_shortcuts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 240),
  url TEXT NOT NULL CHECK(length(url) <= 2048),
  icon TEXT NOT NULL DEFAULT 'link',
  category TEXT NOT NULL DEFAULT 'Snelkoppelingen' CHECK(length(category) <= 40),
  open_mode TEXT NOT NULL DEFAULT 'new' CHECK(open_mode IN ('same','new')),
  audience_type TEXT NOT NULL CHECK(audience_type IN ('personal','person','team','organization')),
  organization_unit_id TEXT REFERENCES organization_units(id) ON DELETE CASCADE,
  team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(
    (audience_type='personal' AND organization_unit_id IS NULL AND team_id IS NULL) OR
    (audience_type='person' AND organization_unit_id IS NOT NULL AND team_id IS NULL) OR
    (audience_type='team' AND organization_unit_id IS NOT NULL AND team_id IS NOT NULL) OR
    (audience_type='organization' AND organization_unit_id IS NOT NULL AND team_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_dashboard_shortcuts_audience
  ON dashboard_shortcuts(active,audience_type,organization_unit_id,team_id,sort_order);
CREATE INDEX IF NOT EXISTS idx_dashboard_shortcuts_creator
  ON dashboard_shortcuts(created_by,updated_at);

CREATE TABLE IF NOT EXISTS dashboard_shortcut_users (
  shortcut_id TEXT NOT NULL REFERENCES dashboard_shortcuts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation TEXT NOT NULL CHECK(relation IN ('include','exclude')),
  PRIMARY KEY(shortcut_id,user_id,relation)
);
CREATE INDEX IF NOT EXISTS idx_dashboard_shortcut_users_user
  ON dashboard_shortcut_users(user_id,relation,shortcut_id);

INSERT INTO d1_migrations(name) VALUES ('0014_dashboard_shortcuts.sql');

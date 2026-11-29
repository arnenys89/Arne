PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO applications
  (id,name,description,url,icon,category,status,sort_order,access_audience)
VALUES
  ('drukkerij','Drukkerij','Drukwerk aanvragen, afdrukken en opvolgen','/drukkerij','printer','Onderwijs','active',75,'');

INSERT OR IGNORE INTO roles(id,application_id,name,description,permissions_json)
VALUES
 ('drukkerij-aanvrager','drukkerij','Aanvrager','Drukwerk aanvragen en eigen opdrachten opvolgen',
  '["print.request","print.read_own","print.file.read_own"]'),
 ('drukkerij-drukker','drukkerij','Drukker','Drukopdrachten van de toegewezen campus verwerken en afdrukken',
  '["print.queue","print.status.update","print.file.read_campus"]'),
 ('drukkerij-leidinggevende','drukkerij','Leidinggevende','Alle drukopdrachten van de school opvolgen en rapporteren',
  '["print.read_all","print.file.read_all","print.filters","print.manage_class_counts"]');

CREATE TABLE IF NOT EXISTS print_user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_campus_id TEXT REFERENCES campuses(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS print_class_counts (
  class_id TEXT PRIMARY KEY REFERENCES classes(id) ON DELETE CASCADE,
  pupil_count INTEGER NOT NULL CHECK(pupil_count >= 0 AND pupil_count <= 500),
  source TEXT NOT NULL DEFAULT 'manual',
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS print_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  organization_unit_id TEXT NOT NULL REFERENCES organization_units(id),
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  school_year_id TEXT NOT NULL REFERENCES school_years(id),
  class_id TEXT NOT NULL REFERENCES classes(id),
  class_code_snapshot TEXT NOT NULL,
  pupil_count INTEGER NOT NULL DEFAULT 0 CHECK(pupil_count >= 0),
  copies INTEGER NOT NULL CHECK(copies >= 1 AND copies <= 5000),
  print_type TEXT NOT NULL CHECK(print_type IN ('toets','examen','cursus','taak','andere')),
  other_description TEXT NOT NULL DEFAULT '',
  color_mode TEXT NOT NULL CHECK(color_mode IN ('zwartwit','kleur')),
  color_motivation TEXT NOT NULL DEFAULT '',
  no_punch INTEGER NOT NULL DEFAULT 0 CHECK(no_punch IN (0,1)),
  teacher_copies INTEGER NOT NULL DEFAULT 0 CHECK(teacher_copies IN (0,1)),
  teacher_copies_count INTEGER NOT NULL DEFAULT 0 CHECK(teacher_copies_count >= 0 AND teacher_copies_count <= 100),
  desired_date TEXT,
  original_filename TEXT NOT NULL,
  file_key TEXT NOT NULL UNIQUE,
  file_size INTEGER NOT NULL CHECK(file_size > 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','in_progress','printed')),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  printed_at TEXT,
  printed_by_user_id TEXT REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_print_jobs_user_date ON print_jobs(user_id,submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_print_jobs_campus_date ON print_jobs(campus_id,desired_date,status);
CREATE INDEX IF NOT EXISTS idx_print_jobs_class_year ON print_jobs(class_id,school_year_id);
CREATE INDEX IF NOT EXISTS idx_print_jobs_status ON print_jobs(status,desired_date);

CREATE TABLE IF NOT EXISTS print_job_events (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES print_jobs(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id),
  actor_email TEXT NOT NULL,
  event TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_print_job_events_job ON print_job_events(job_id,created_at);

-- Every active user already explicitly connected to Richtpunt campus Ninove-Zottegem
-- receives the applicant role inside that school scope. Printer and leadership roles
-- remain assignable per campus/school in the central SAPOV rights matrix.
INSERT OR IGNORE INTO user_application_access_scopes
  (user_id,application_id,organization_unit_id,enabled,updated_by,scope_verified)
SELECT user_id,'drukkerij','school-richtpunt-ninove-zottegem',1,'migration:drukkerij',1
FROM user_organization_memberships
WHERE organization_unit_id='school-richtpunt-ninove-zottegem'
  AND enabled=1 AND scope_verified=1;

INSERT OR IGNORE INTO user_application_role_scopes
  (user_id,application_id,role_id,organization_unit_id,enabled,updated_by,scope_verified)
SELECT user_id,'drukkerij','drukkerij-aanvrager','school-richtpunt-ninove-zottegem',1,'migration:drukkerij',1
FROM user_organization_memberships
WHERE organization_unit_id='school-richtpunt-ninove-zottegem'
  AND enabled=1 AND scope_verified=1;

INSERT OR IGNORE INTO audit_events
  (id,actor_email,action,target_type,target_id,details_json)
VALUES
  ('migration:drukkerij','system@sapoov.local','application.bootstrap','application','drukkerij',
   '{"application":"drukkerij","scope":"school-richtpunt-ninove-zottegem","default_role":"Aanvrager"}');

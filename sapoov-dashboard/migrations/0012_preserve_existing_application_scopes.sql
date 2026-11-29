PRAGMA foreign_keys = ON;

-- Migration 0011 established school memberships for Datawijsheid, but the
-- existing application grants belong to the legacy identity service. Keep
-- those grants exactly at their previous board-wide boundary so other SAPOV
-- applications are not changed by the Datawijsheid release.
UPDATE user_application_access_scopes
SET organization_unit_id='schoolbestuur-provinciebestuur-oost-vlaanderen',
    scope_verified=0,
    updated_by='migration:preserve-existing-application-scopes',
    updated_at=CURRENT_TIMESTAMP
WHERE application_id <> 'datawijsheid'
  AND organization_unit_id='school-richtpunt-ninove-zottegem'
  AND updated_by='migration:richtpunt-domain-bootstrap';

UPDATE user_application_role_scopes
SET organization_unit_id='schoolbestuur-provinciebestuur-oost-vlaanderen',
    scope_verified=0,
    updated_by='migration:preserve-existing-application-scopes',
    updated_at=CURRENT_TIMESTAMP
WHERE application_id <> 'datawijsheid'
  AND organization_unit_id='school-richtpunt-ninove-zottegem'
  AND updated_by='migration:richtpunt-domain-bootstrap';

INSERT OR IGNORE INTO audit_events
  (id,actor_email,action,target_type,target_id,details_json)
VALUES
  ('migration:preserve-existing-application-scopes','system@sapoov.local',
   'organization.application_scopes.preserved','organization_unit',
   'school-richtpunt-ninove-zottegem',
   '{"reason":"Datawijsheid-only production release","otherApplications":"unchanged"}');

INSERT INTO d1_migrations(name) VALUES ('0012_preserve_existing_application_scopes.sql');

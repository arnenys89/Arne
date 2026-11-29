PRAGMA foreign_keys = ON;

-- The existing production user directory contains 100 active accounts on the
-- Richtpunt Ninove-Zottegem domain. These users belong to that school, not to
-- the entire school board. The legacy PTIZ account is deliberately not included.
INSERT OR IGNORE INTO user_organization_memberships
  (user_id,organization_unit_id,enabled,scope_verified,updated_by)
SELECT id,'school-richtpunt-ninove-zottegem',1,1,'migration:richtpunt-domain-bootstrap'
FROM users
WHERE status='active'
  AND lower(email) LIKE '%@richtpuntninovezottegem.be';

-- Move only those users' legacy board-level grants to their actual school.
-- This preserves their current application access while narrowing their data scope.
UPDATE user_application_access_scopes
SET organization_unit_id='school-richtpunt-ninove-zottegem',
    scope_verified=1,
    updated_by='migration:richtpunt-domain-bootstrap',
    updated_at=CURRENT_TIMESTAMP
WHERE organization_unit_id='schoolbestuur-provinciebestuur-oost-vlaanderen'
  AND user_id IN (
    SELECT id FROM users
    WHERE status='active'
      AND lower(email) LIKE '%@richtpuntninovezottegem.be'
  );

UPDATE user_application_role_scopes
SET organization_unit_id='school-richtpunt-ninove-zottegem',
    scope_verified=1,
    updated_by='migration:richtpunt-domain-bootstrap',
    updated_at=CURRENT_TIMESTAMP
WHERE organization_unit_id='schoolbestuur-provinciebestuur-oost-vlaanderen'
  AND user_id IN (
    SELECT id FROM users
    WHERE status='active'
      AND lower(email) LIKE '%@richtpuntninovezottegem.be'
  );

INSERT OR IGNORE INTO audit_events
  (id,actor_email,action,target_type,target_id,details_json)
VALUES
  ('migration:richtpunt-domain-bootstrap','system@sapoov.local',
   'organization.membership.bootstrap','organization_unit',
   'school-richtpunt-ninove-zottegem',
   '{"rule":"email-domain","domain":"richtpuntninovezottegem.be","scope":"school"}');

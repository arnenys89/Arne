PRAGMA foreign_keys = ON;

-- The existing production user directory contains active accounts on both the
-- current Richtpunt domain and the legacy PTIZ domain. Both domains belong to
-- Richtpunt Ninove-Zottegem; these users are scoped to that school, not the board.
INSERT OR IGNORE INTO user_organization_memberships
  (user_id,organization_unit_id,enabled,scope_verified,updated_by)
SELECT id,'school-richtpunt-ninove-zottegem',1,1,'migration:richtpunt-domain-bootstrap'
FROM users
WHERE status='active'
  AND (lower(email) LIKE '%@richtpuntninovezottegem.be'
       OR lower(email) LIKE '%@ptiz.be');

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
      AND (lower(email) LIKE '%@richtpuntninovezottegem.be'
           OR lower(email) LIKE '%@ptiz.be')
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
      AND (lower(email) LIKE '%@richtpuntninovezottegem.be'
           OR lower(email) LIKE '%@ptiz.be')
  );

INSERT OR IGNORE INTO audit_events
  (id,actor_email,action,target_type,target_id,details_json)
VALUES
  ('migration:richtpunt-domain-bootstrap','system@sapoov.local',
   'organization.membership.bootstrap','organization_unit',
   'school-richtpunt-ninove-zottegem',
   '{"rule":"email-domain","domains":["richtpuntninovezottegem.be","ptiz.be"],"scope":"school"}');

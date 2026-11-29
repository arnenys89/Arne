import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0008_organization_source_mappings.sql"
BOOTSTRAP_MIGRATION = ROOT / "migrations" / "0011_bootstrap_richtpunt_memberships.sql"
SCOPE_ISOLATION_MIGRATION = ROOT / "migrations" / "0012_preserve_existing_application_scopes.sql"


class Migration0008Tests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript("""
            CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active');
            CREATE TABLE applications (id TEXT PRIMARY KEY, name TEXT NOT NULL);
            CREATE TABLE roles (
                id TEXT PRIMARY KEY,
                application_id TEXT REFERENCES applications(id),
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                permissions_json TEXT NOT NULL DEFAULT '[]'
            );
            CREATE TABLE organization_units (
                id TEXT PRIMARY KEY,
                parent_id TEXT REFERENCES organization_units(id),
                unit_type TEXT NOT NULL,
                name TEXT NOT NULL
            );
            CREATE TABLE audit_events (id TEXT PRIMARY KEY, actor_email TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT, details_json TEXT NOT NULL DEFAULT '{}');
            CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);
            CREATE TABLE user_application_access_scopes (
                user_id TEXT NOT NULL,
                application_id TEXT NOT NULL,
                organization_unit_id TEXT NOT NULL,
                enabled INTEGER NOT NULL,
                updated_by TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE user_application_role_scopes (
                user_id TEXT NOT NULL,
                application_id TEXT NOT NULL,
                role_id TEXT NOT NULL,
                organization_unit_id TEXT NOT NULL,
                enabled INTEGER NOT NULL,
                updated_by TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO users(id,email) VALUES ('u1', 'school@example.test');
            INSERT INTO applications VALUES ('datawijsheid', 'Datawijsheid');
            INSERT INTO organization_units VALUES ('school-a', NULL, 'school', 'School A');
            INSERT INTO user_application_access_scopes
                (user_id, application_id, organization_unit_id, enabled, updated_by)
                VALUES ('u1', 'datawijsheid', 'school-a', 1, 'legacy');
        """)
        self.db.executescript(MIGRATION.read_text(encoding="utf-8"))

    def tearDown(self):
        self.db.close()

    def test_legacy_scopes_are_unverified_by_default(self):
        row = self.db.execute(
            "SELECT enabled, scope_verified FROM user_application_access_scopes"
        ).fetchone()
        self.assertEqual(row, (1, 0))

    def test_membership_table_exists_and_defaults_to_unverified(self):
        self.db.execute(
            "INSERT INTO user_organization_memberships(user_id, organization_unit_id) VALUES('u1','school-a')"
        )
        row = self.db.execute(
            "SELECT enabled, scope_verified FROM user_organization_memberships"
        ).fetchone()
        self.assertEqual(row, (1, 0))

    def test_source_mapping_rejects_duplicate_source_id_across_units(self):
        self.db.execute("INSERT INTO organization_units VALUES ('school-b', NULL, 'school', 'School B')")
        self.db.execute(
            "INSERT INTO organization_unit_source_ids(organization_unit_id,source_system,source_id) VALUES('school-a','agodi','12345')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO organization_unit_source_ids(organization_unit_id,source_system,source_id) VALUES('school-b','agodi','12345')"
            )

    def test_datawijsheid_default_roles_are_seeded(self):
        roles = dict(self.db.execute("SELECT id, permissions_json FROM roles WHERE application_id='datawijsheid'"))
        self.assertIn("datawijsheid-lezer", roles)
        self.assertIn("datawijsheid-beheerder", roles)
        self.assertIn("data.import", roles["datawijsheid-beheerder"])


    def test_richtpunt_domain_bootstrap_limits_existing_accounts_to_their_school(self):
        self.db.executescript("""
            INSERT INTO organization_units VALUES
              ('schoolbestuur-provinciebestuur-oost-vlaanderen', NULL, 'schoolbestuur', 'Provinciebestuur Oost-Vlaanderen'),
              ('school-richtpunt-ninove-zottegem', 'schoolbestuur-provinciebestuur-oost-vlaanderen', 'school', 'Richtpunt campus Ninove-Zottegem');
            INSERT INTO users(id,email,status) VALUES
              ('u-richtpunt','leerkracht@richtpuntninovezottegem.be','active'),
              ('u-ptiz','arne.nys@ptiz.be','active'),
              ('u-unrelated','oude@example.org','active');
            INSERT INTO user_application_access_scopes
              (user_id,application_id,organization_unit_id,enabled,updated_by)
              VALUES
              ('u-richtpunt','datawijsheid','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-ptiz','datawijsheid','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-unrelated','datawijsheid','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-richtpunt','bestelplatform','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-ptiz','bestelplatform','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy');
            INSERT INTO user_application_role_scopes
              (user_id,application_id,role_id,organization_unit_id,enabled,updated_by)
              VALUES
              ('u-richtpunt','datawijsheid','datawijsheid-lezer','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-ptiz','datawijsheid','datawijsheid-lezer','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-unrelated','datawijsheid','datawijsheid-lezer','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-richtpunt','bestelplatform','bestelplatform-lezer','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy'),
              ('u-ptiz','bestelplatform','bestelplatform-lezer','schoolbestuur-provinciebestuur-oost-vlaanderen',1,'legacy');
        """)
        self.db.executescript(BOOTSTRAP_MIGRATION.read_text(encoding="utf-8"))

        membership = self.db.execute(
            "SELECT organization_unit_id, enabled, scope_verified FROM user_organization_memberships WHERE user_id='u-richtpunt'"
        ).fetchone()
        self.assertEqual(membership, ('school-richtpunt-ninove-zottegem', 1, 1))
        ptiz_membership = self.db.execute(
            "SELECT organization_unit_id, enabled, scope_verified FROM user_organization_memberships WHERE user_id='u-ptiz'"
        ).fetchone()
        self.assertEqual(ptiz_membership, ('school-richtpunt-ninove-zottegem', 1, 1))
        unrelated_membership = self.db.execute(
            "SELECT COUNT(*) FROM user_organization_memberships WHERE user_id='u-unrelated'"
        ).fetchone()[0]
        self.assertEqual(unrelated_membership, 0)

        school_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_access_scopes WHERE user_id='u-richtpunt' AND application_id='datawijsheid'"
        ).fetchone()
        self.assertEqual(school_scope, ('school-richtpunt-ninove-zottegem', 1))
        legacy_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_access_scopes WHERE user_id='u-unrelated'"
        ).fetchone()
        self.assertEqual(legacy_scope, ('schoolbestuur-provinciebestuur-oost-vlaanderen', 0))

        role_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_role_scopes WHERE user_id='u-richtpunt' AND application_id='datawijsheid'"
        ).fetchone()
        self.assertEqual(role_scope, ('school-richtpunt-ninove-zottegem', 1))
        legacy_role_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_role_scopes WHERE user_id='u-unrelated'"
        ).fetchone()
        self.assertEqual(legacy_role_scope, ('schoolbestuur-provinciebestuur-oost-vlaanderen', 0))
        audit_count = self.db.execute(
            "SELECT COUNT(*) FROM audit_events WHERE action='organization.membership.bootstrap'"
        ).fetchone()[0]
        self.assertEqual(audit_count, 1)

        # The Datawijsheid release must not change existing grants for other apps.
        self.db.executescript(SCOPE_ISOLATION_MIGRATION.read_text(encoding="utf-8"))
        other_app_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_access_scopes WHERE user_id='u-richtpunt' AND application_id='bestelplatform'"
        ).fetchone()
        self.assertEqual(other_app_scope, ('schoolbestuur-provinciebestuur-oost-vlaanderen', 0))
        other_app_role = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_role_scopes WHERE user_id='u-richtpunt' AND application_id='bestelplatform'"
        ).fetchone()
        self.assertEqual(other_app_role, ('schoolbestuur-provinciebestuur-oost-vlaanderen', 0))
        datawijsheid_scope = self.db.execute(
            "SELECT organization_unit_id, scope_verified FROM user_application_access_scopes WHERE user_id='u-richtpunt' AND application_id='datawijsheid'"
        ).fetchone()
        self.assertEqual(datawijsheid_scope, ('school-richtpunt-ninove-zottegem', 1))


if __name__ == "__main__":
    unittest.main()

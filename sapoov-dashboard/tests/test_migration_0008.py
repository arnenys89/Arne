import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0008_organization_source_mappings.sql"


class Migration0008Tests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript("""
            CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL);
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
            INSERT INTO users VALUES ('u1', 'school@example.test');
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


if __name__ == "__main__":
    unittest.main()

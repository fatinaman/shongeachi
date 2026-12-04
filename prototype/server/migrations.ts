/*
  The database tables, as numbered steps. A step is never changed once it has been deployed:
  add a new one to the end. `npm run migrate` applies the missing ones; so does every server start.
*/
const APPEND_ONLY = `CREATE OR REPLACE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.allow_reset', true) = 'on' THEN RETURN NULL; END IF;
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$`;

export const MIGRATIONS: string[][] = [
  // 1: everything the prototype had in SQLite, in Postgres.
  [
    `CREATE TABLE server_secret (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)`,
    `CREATE TABLE users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL UNIQUE, role TEXT NOT NULL, title TEXT NOT NULL,
      disabled BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL, seen_at BIGINT NOT NULL
    )`,
    `CREATE INDEX sessions_user ON sessions (user_id)`,
    `CREATE TABLE login_codes (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, code_hash TEXT NOT NULL,
      expires_at BIGINT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE care_items (
      id TEXT PRIMARY KEY, elder TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, due TEXT NOT NULL,
      vendor_paisa BIGINT NOT NULL, fee_paisa BIGINT NOT NULL, data TEXT NOT NULL, position INTEGER NOT NULL
    )`,
    `CREATE TABLE history (
      n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, item_id TEXT NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL
    )`,
    `CREATE INDEX history_item ON history (item_id, n)`,
    `CREATE TABLE ledger (
      id TEXT PRIMARY KEY, date TEXT NOT NULL, what TEXT NOT NULL, elder TEXT NOT NULL,
      vendor_paisa BIGINT NOT NULL, fee_paisa BIGINT NOT NULL, currency TEXT NOT NULL DEFAULT 'BDT',
      approved_by TEXT NOT NULL, receipt TEXT, no_receipt TEXT, position INTEGER NOT NULL
    )`,
    `CREATE TABLE medicines (
      n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, elder TEXT NOT NULL, name TEXT NOT NULL, dose TEXT NOT NULL,
      timing TEXT NOT NULL, source TEXT NOT NULL, confirmed_by TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true
    )`,
    `CREATE TABLE drafts (n INTEGER GENERATED ALWAYS AS IDENTITY, id TEXT PRIMARY KEY, elder TEXT NOT NULL, data TEXT NOT NULL)`,
    `CREATE TABLE documents (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, elder TEXT NOT NULL, name TEXT NOT NULL, date TEXT NOT NULL,
      mime TEXT, body BYTEA
    )`,
    `CREATE TABLE questions (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, elder TEXT NOT NULL, text TEXT NOT NULL)`,
    `CREATE TABLE pauses (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, from_date TEXT NOT NULL, to_date TEXT NOT NULL, reason TEXT NOT NULL)`,
    `CREATE TABLE complaints (id TEXT PRIMARY KEY, text TEXT NOT NULL, raised TEXT NOT NULL, status TEXT NOT NULL, position INTEGER NOT NULL)`,
    `CREATE TABLE invites (n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL)`,
    `CREATE TABLE visit_records (
      n INTEGER GENERATED ALWAYS AS IDENTITY, id TEXT PRIMARY KEY, saved_at TEXT NOT NULL, minutes INTEGER NOT NULL,
      serious BOOLEAN NOT NULL, answers TEXT NOT NULL
    )`,
    `CREATE TABLE received (client_id TEXT PRIMARY KEY)`,
    `CREATE TABLE card_views (n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, elder TEXT NOT NULL, at TEXT NOT NULL, place TEXT NOT NULL)`,
    `CREATE TABLE desk_steps (n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, case_id TEXT NOT NULL, text TEXT NOT NULL)`,
    `CREATE TABLE desk_closed (case_id TEXT PRIMARY KEY, outcome TEXT NOT NULL)`,
    `CREATE TABLE leads (n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, data TEXT NOT NULL)`,
    `CREATE TABLE audit (n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL)`,
    APPEND_ONLY,
    `CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit FOR EACH ROW EXECUTE FUNCTION append_only()`,
    `CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit FOR EACH STATEMENT EXECUTE FUNCTION append_only()`,
    `CREATE TRIGGER history_append_only BEFORE UPDATE ON history FOR EACH ROW EXECUTE FUNCTION append_only()`,
  ],
];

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

  /*
    2: many families. Every record belongs to a family; companions are linked to families (many to
    many). Until now each database held only the one sample family, so its rows are cleared here and
    the families are seeded again; accounts and sessions are kept.
  */
  [
    `SELECT set_config('app.allow_reset', 'on', true)`,
    `TRUNCATE history, care_items, ledger, medicines, drafts, documents, questions, pauses, complaints, invites, visit_records, received, card_views, desk_steps, desk_closed, audit, settings RESTART IDENTITY`,
    `CREATE TABLE families (
      id TEXT PRIMARY KEY, n INTEGER GENERATED ALWAYS AS IDENTITY, name TEXT NOT NULL, profile TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE family_members (
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (family_id, user_id)
    )`,
    `CREATE INDEX family_members_user ON family_members (user_id)`,
    `CREATE TABLE carer_assignments (
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      main BOOLEAN NOT NULL DEFAULT false, since TEXT NOT NULL,
      PRIMARY KEY (family_id, user_id)
    )`,
    `CREATE INDEX carer_assignments_user ON carer_assignments (user_id)`,
    // At most one main companion for each family.
    `CREATE UNIQUE INDEX carer_assignments_one_main ON carer_assignments (family_id) WHERE main`,
    `CREATE TABLE cards (
      token_hash TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      elder TEXT NOT NULL, version INTEGER NOT NULL
    )`,
    `ALTER TABLE users ADD COLUMN profile TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE sessions ADD COLUMN family_id TEXT REFERENCES families(id) ON DELETE SET NULL`,

    // Settings, items, history, ledger, complaints and desk cases: their keys are per family.
    `ALTER TABLE settings ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `ALTER TABLE settings DROP CONSTRAINT settings_pkey, ADD PRIMARY KEY (family_id, key)`,
    `ALTER TABLE care_items ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `ALTER TABLE care_items DROP CONSTRAINT care_items_pkey, ADD PRIMARY KEY (family_id, id)`,
    `ALTER TABLE history ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `DROP INDEX history_item`,
    `CREATE INDEX history_item ON history (family_id, item_id, n)`,
    `ALTER TABLE ledger ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `ALTER TABLE ledger DROP CONSTRAINT ledger_pkey, ADD PRIMARY KEY (family_id, id)`,
    `ALTER TABLE complaints ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `ALTER TABLE complaints DROP CONSTRAINT complaints_pkey, ADD PRIMARY KEY (family_id, id)`,
    `ALTER TABLE desk_closed ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
    `ALTER TABLE desk_closed DROP CONSTRAINT desk_closed_pkey, ADD PRIMARY KEY (family_id, case_id)`,
    ...["medicines", "drafts", "documents", "questions", "pauses", "invites", "visit_records", "card_views", "desk_steps"].flatMap((table) => [
      `ALTER TABLE ${table} ADD COLUMN family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE`,
      `CREATE INDEX ${table}_family ON ${table} (family_id)`,
    ]),
    // The audit log is for the whole service; a family is noted where there is one.
    `ALTER TABLE audit ADD COLUMN family_id TEXT`,
  ],

  // 3: passwords, usernames and one-time sign-in links. The 6-digit codes stay, as the second step.
  [
    `ALTER TABLE users ADD COLUMN password_hash TEXT, ADD COLUMN username TEXT`,
    `CREATE UNIQUE INDEX users_username ON users (lower(username)) WHERE username IS NOT NULL`,
    `CREATE TABLE login_links (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at BIGINT NOT NULL
    )`,
    `CREATE INDEX login_links_user ON login_links (user_id)`,
    // A session opened by a link may set a new password without the old one, for a while.
    `ALTER TABLE sessions ADD COLUMN reset_until BIGINT`,
  ],

  // 4: people applying to be companions, with their interview and the office's checks.
  [
    `CREATE TABLE applications (
      id TEXT PRIMARY KEY, n INTEGER GENERATED ALWAYS AS IDENTITY, ref TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      email TEXT NOT NULL, interview TEXT NOT NULL, data TEXT NOT NULL, checks TEXT NOT NULL DEFAULT '{}', notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, decided_at TEXT NOT NULL DEFAULT '', decided_by TEXT NOT NULL DEFAULT '',
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL
    )`,
    // One applicant to an interview slot.
    `CREATE UNIQUE INDEX applications_slot ON applications (interview) WHERE status = 'interview'`,
  ],

  // 5: families booking care on the site, before the office makes the family.
  [
    `CREATE TABLE bookings (
      id TEXT PRIMARY KEY, n INTEGER GENERATED ALWAYS AS IDENTITY, ref TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, specialised BOOLEAN NOT NULL DEFAULT false,
      family_id TEXT REFERENCES families(id) ON DELETE SET NULL, created_at TEXT NOT NULL, decided_at TEXT NOT NULL DEFAULT '',
      decided_by TEXT NOT NULL DEFAULT '', visit TEXT NOT NULL DEFAULT '', carer TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX bookings_user ON bookings (user_id)`,
  ],

  // 6: voice notes from visits and photos of receipts.
  [
    `CREATE TABLE media (
      id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref TEXT NOT NULL,
      elder TEXT NOT NULL DEFAULT '', about TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, body BYTEA NOT NULL,
      by_name TEXT NOT NULL, at TEXT NOT NULL
    )`,
    `CREATE INDEX media_family ON media (family_id, at)`,
  ],

  // 7: where companions are while on duty: the latest position only.
  [
    `CREATE TABLE locations (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
      accuracy INTEGER NOT NULL, at TEXT NOT NULL
    )`,
  ],

  // 8: a companion asks the office to change their phone number; the office decides.
  [
    `CREATE TABLE staff_requests (
      id TEXT PRIMARY KEY, n INTEGER GENERATED ALWAYS AS IDENTITY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL,
      decided_at TEXT NOT NULL DEFAULT '', decided_by TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT ''
    )`,
  ],

  // 9: visit reports. Who made the visit, and the care lead's approval with a line for the family.
  [
    `ALTER TABLE visit_records ADD COLUMN carer TEXT NOT NULL DEFAULT '', ADD COLUMN approved_by TEXT NOT NULL DEFAULT '',
      ADD COLUMN approved_at TEXT NOT NULL DEFAULT '', ADD COLUMN summary TEXT NOT NULL DEFAULT ''`,
  ],

  // 10: the parents' own screen. Each family has a 6-digit code; a phone signed in with it stays signed in.
  [
    `CREATE TABLE parent_codes (family_id TEXT PRIMARY KEY REFERENCES families(id) ON DELETE CASCADE, code TEXT NOT NULL UNIQUE)`,
    `CREATE TABLE parent_sessions (
      token_hash TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL, seen_at BIGINT NOT NULL
    )`,
    `CREATE INDEX parent_sessions_family ON parent_sessions (family_id)`,
  ],

  // 11: sign-in through Supabase Auth. Each account is linked to its Supabase user when first needed.
  [`ALTER TABLE users ADD COLUMN auth_id TEXT UNIQUE`],
];

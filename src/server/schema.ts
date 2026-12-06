import type { D1Database } from "./d1";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    units TEXT NOT NULL DEFAULT 'imperial',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_records (
    user_id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)",
  `CREATE TABLE IF NOT EXISTS webauthn_credentials (
    credential_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]',
    device_type TEXT NOT NULL,
    backed_up INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS webauthn_credentials_user ON webauthn_credentials(user_id)",
  `CREATE TABLE IF NOT EXISTS webauthn_flows (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    user_id TEXT,
    challenge TEXT NOT NULL,
    payload TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS webauthn_flows_expiry ON webauthn_flows(expires_at)",
  `CREATE TABLE IF NOT EXISTS recovery_keys (
    user_id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS contributions (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    target_slug TEXT,
    slug TEXT,
    name TEXT,
    region TEXT,
    lat REAL,
    lon REAL,
    source_url TEXT NOT NULL,
    notes TEXT NOT NULL,
    license TEXT NOT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewer_id TEXT,
    review_note TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS contributions_status ON contributions(status)",
  "CREATE INDEX IF NOT EXISTS contributions_author ON contributions(author_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS contributions_approved_slug ON contributions(slug) WHERE slug IS NOT NULL AND status = 'approved'",
  `CREATE TABLE IF NOT EXISTS place_promotions (
    slug TEXT PRIMARY KEY,
    source_url TEXT NOT NULL,
    reviewer_id TEXT NOT NULL,
    promoted_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS place_candidates (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    discipline TEXT NOT NULL,
    subtype TEXT NOT NULL,
    name TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT '',
    proposed_id TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewer_id TEXT,
    reviewed_at TEXT,
    decision_note TEXT,
    published_at TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS place_candidates_status ON place_candidates(status)",
  "CREATE INDEX IF NOT EXISTS place_candidates_proposed ON place_candidates(proposed_id)",
  `CREATE TABLE IF NOT EXISTS published_places (
    id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL UNIQUE,
    payload TEXT NOT NULL,
    published_at TEXT NOT NULL,
    published_by TEXT NOT NULL
  )`,
];

const ready = new WeakMap<object, Promise<void>>();

export function ensureSchema(db: D1Database): Promise<void> {
  const existing = ready.get(db);
  if (existing) return existing;

  const pending = db
    .batch(SCHEMA.map((statement) => db.prepare(statement)))
    .then(() => undefined)
    .catch((error: unknown) => {
      /* A transient D1 failure must not poison every later request in this
         isolate, so the rejected promise is dropped and the next call retries. */
      ready.delete(db);
      throw error;
    });
  ready.set(db, pending);
  return pending;
}

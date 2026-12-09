-- Canonical alpine store. Plain SQL, one SQLite file, no server.
--
-- The spine is the same as the climbing store: raw source rows are kept
-- exactly as imported, a canonical objective points at them, and every check
-- leaves a verification event. Geometry is GeoJSON text; a later PostGIS
-- loader is a port, not a redesign.
--
-- `alpine_routes` is a separate table from `alpine_objectives`. A route is a
-- way of climbing an objective, never another mountain.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS data_sources (
  id TEXT PRIMARY KEY,
  name TEXT,
  licence TEXT,
  licence_url TEXT,
  attribution TEXT,
  terms TEXT,
  endpoint TEXT,
  cadence TEXT,
  version TEXT,
  fetched_at TEXT
);

CREATE TABLE IF NOT EXISTS import_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  detail_json TEXT
);

-- One row per source feature, exactly as imported. A canonical objective never
-- replaces a source row; it points at it.
CREATE TABLE IF NOT EXISTS source_records (
  record_key TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  name TEXT,
  name_norm TEXT,
  kind TEXT NOT NULL,
  lat REAL,
  lon REAL,
  country TEXT,
  region TEXT,
  path_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '{}',
  description TEXT,
  source_url TEXT,
  raw_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  source_version TEXT,
  geometry_json TEXT,
  geometry_kind TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS source_records_uid ON source_records(source_id, source_uid);
CREATE INDEX IF NOT EXISTS source_records_name ON source_records(name_norm);
CREATE INDEX IF NOT EXISTS source_records_pos ON source_records(lat, lon);

-- A mountain is an objective. Its identity, position, evidence and score live
-- here; the ascent routes hang off it in alpine_routes.
CREATE TABLE IF NOT EXISTS alpine_objectives (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  qid TEXT,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  lat REAL,
  lon REAL,
  elevation_m REAL,
  prominence_m REAL,
  isolation_km REAL,
  country TEXT,
  region TEXT,
  range TEXT,
  parent_name TEXT,
  place_slug TEXT,
  first_ascent_date TEXT,
  first_ascent_person TEXT,
  wikipedia TEXT,
  score REAL,
  tier TEXT,
  verification TEXT NOT NULL DEFAULT 'unconfirmed',
  publication TEXT NOT NULL DEFAULT 'unconfirmed',
  excluded_reason TEXT,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS alpine_objectives_name ON alpine_objectives(name_norm);
CREATE INDEX IF NOT EXISTS alpine_objectives_pos ON alpine_objectives(lat, lon);
CREATE INDEX IF NOT EXISTS alpine_objectives_qid ON alpine_objectives(qid);
CREATE INDEX IF NOT EXISTS alpine_objectives_pub ON alpine_objectives(publication);

CREATE TABLE IF NOT EXISTS alpine_routes (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  objective_id TEXT,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  lat REAL,
  lon REAL,
  route_type TEXT NOT NULL DEFAULT 'alpine',
  grade TEXT,
  grade_system TEXT,
  rock_grade TEXT,
  ice_grade TEXT,
  mixed_grade TEXT,
  length_m REAL,
  elevation_gain_m REAL,
  styles_json TEXT NOT NULL DEFAULT '[]',
  first_ascent TEXT,
  description TEXT,
  source_url TEXT,
  geometry_json TEXT,
  verification TEXT NOT NULL DEFAULT 'unconfirmed',
  publication TEXT NOT NULL DEFAULT 'unconfirmed',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS alpine_routes_objective ON alpine_routes(objective_id);
CREATE INDEX IF NOT EXISTS alpine_routes_pub ON alpine_routes(publication);

-- Stated in the schema from the start so a later source can use it. No row is
-- written until a source documents a distinct variant.
CREATE TABLE IF NOT EXISTS alpine_route_variants (
  route_id TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  note TEXT,
  PRIMARY KEY (route_id, variant_id)
);

CREATE TABLE IF NOT EXISTS mountain_ranges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  source_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mountain_relationships (
  child_id TEXT NOT NULL,
  parent_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  source_id TEXT NOT NULL,
  PRIMARY KEY (child_id, parent_id, relation, source_id)
);

CREATE TABLE IF NOT EXISTS qualification_assessments (
  objective_id TEXT NOT NULL,
  assessed_at TEXT NOT NULL,
  score REAL NOT NULL,
  tier TEXT,
  criteria_json TEXT NOT NULL,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  state TEXT NOT NULL,
  reasons_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS entity_sources (
  objective_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  match_method TEXT NOT NULL,
  match_confidence REAL NOT NULL,
  distance_m REAL,
  first_seen TEXT,
  PRIMARY KEY (objective_id, source_id, source_uid)
);

CREATE TABLE IF NOT EXISTS external_links (
  objective_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_id TEXT NOT NULL,
  url TEXT,
  link_type TEXT,
  match_confidence REAL NOT NULL,
  PRIMARY KEY (objective_id, provider, external_id)
);

CREATE TABLE IF NOT EXISTS route_geometries (
  route_id TEXT NOT NULL,
  geojson TEXT,
  geometry_kind TEXT,
  PRIMARY KEY (route_id)
);

CREATE TABLE IF NOT EXISTS verification_events (
  subject_id TEXT NOT NULL,
  subject_kind TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  state TEXT NOT NULL,
  score REAL NOT NULL,
  checks_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_candidates (
  a_key TEXT NOT NULL,
  b_key TEXT NOT NULL,
  score REAL NOT NULL,
  method TEXT NOT NULL,
  decision TEXT NOT NULL,
  reasons_json TEXT,
  created_at TEXT,
  PRIMARY KEY (a_key, b_key)
);

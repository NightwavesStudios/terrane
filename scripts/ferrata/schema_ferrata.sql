-- Canonical via ferrata store. Plain SQL so a later PostGIS loader is a port,
-- not a remodel. Geometry is GeoJSON text; the working store is SQLite because
-- Terrane has no server and the build must stay offline.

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

-- One row per source feature, exactly as imported. A canonical route never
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
  group_name TEXT,
  tags_json TEXT NOT NULL DEFAULT '{}',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  features_json TEXT NOT NULL DEFAULT '[]',
  description TEXT,
  source_url TEXT,
  raw_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  source_version TEXT,
  geometry_json TEXT,
  geometry_kind TEXT,
  bbox_json TEXT,
  osm_type TEXT,
  osm_id INTEGER,
  osm_version INTEGER,
  osm_timestamp TEXT,
  osm_user TEXT,
  osm_changeset INTEGER,
  parts INTEGER,
  member_count INTEGER,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS source_records_uid ON source_records(source_id, source_uid);
CREATE INDEX IF NOT EXISTS source_records_name ON source_records(name_norm);
CREATE INDEX IF NOT EXISTS source_records_pos ON source_records(lat, lon);
CREATE INDEX IF NOT EXISTS source_records_country ON source_records(country);

CREATE TABLE IF NOT EXISTS canonical_routes (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  country TEXT,
  region TEXT,
  group_name TEXT,
  lat REAL,
  lon REAL,
  publication TEXT NOT NULL DEFAULT 'unconfirmed',
  verification_score REAL,
  source_count INTEGER NOT NULL DEFAULT 0,
  primary_source TEXT NOT NULL,
  primary_uid TEXT NOT NULL,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  grade_raw TEXT,
  grade_system TEXT,
  length_m REAL,
  equipped_length_m REAL,
  elevation_gain_m REAL,
  high_point_m REAL,
  duration_min REAL,
  approach_min REAL,
  descent_text TEXT,
  season TEXT,
  access TEXT,
  status TEXT,
  construction TEXT,
  description TEXT,
  operator TEXT,
  fee TEXT,
  geometry_json TEXT,
  bbox_json TEXT,
  parts INTEGER NOT NULL DEFAULT 0,
  member_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS canonical_routes_name ON canonical_routes(name_norm);
CREATE INDEX IF NOT EXISTS canonical_routes_country ON canonical_routes(country);
CREATE INDEX IF NOT EXISTS canonical_routes_pub ON canonical_routes(publication);

CREATE TABLE IF NOT EXISTS route_names (
  route_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  source_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (route_id, name_norm, source_id)
);

-- Every typed fact keeps the basis that produced it. A value without a basis is
-- not written.
CREATE TABLE IF NOT EXISTS route_attributes (
  route_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  unit TEXT,
  basis TEXT NOT NULL,
  source_id TEXT NOT NULL,
  PRIMARY KEY (route_id, key, value, source_id)
);

CREATE TABLE IF NOT EXISTS route_features (
  route_id TEXT NOT NULL,
  feature TEXT NOT NULL,
  source_id TEXT NOT NULL,
  basis TEXT NOT NULL,
  PRIMARY KEY (route_id, feature, source_id)
);

CREATE TABLE IF NOT EXISTS route_geometry (
  route_id TEXT NOT NULL,
  source_id TEXT,
  geojson TEXT,
  bbox_json TEXT,
  length_m REAL,
  points INTEGER
);

CREATE TABLE IF NOT EXISTS entity_sources (
  route_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  match_method TEXT NOT NULL,
  match_confidence REAL NOT NULL,
  distance_m REAL,
  PRIMARY KEY (route_id, source_id, source_uid)
);
CREATE INDEX IF NOT EXISTS entity_sources_uid ON entity_sources(source_id, source_uid);

CREATE TABLE IF NOT EXISTS external_links (
  route_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_id TEXT NOT NULL,
  url TEXT,
  link_type TEXT,
  match_confidence REAL NOT NULL,
  last_checked_at TEXT,
  PRIMARY KEY (route_id, provider, external_id)
);

CREATE TABLE IF NOT EXISTS verification_events (
  route_id TEXT NOT NULL,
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

CREATE TABLE IF NOT EXISTS country_coverage (
  country TEXT PRIMARY KEY,
  discovered INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  corroborated INTEGER NOT NULL DEFAULT 0,
  sources_json TEXT NOT NULL DEFAULT '[]'
);

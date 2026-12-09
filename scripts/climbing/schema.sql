-- Canonical climbing store. Plain SQL so a later PostGIS loader is a port,
-- not a remodel. Geometry is stored as GeoJSON text; the working store is
-- SQLite because Terrane has no server and the build must stay offline.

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

-- One row per source feature, exactly as imported. A canonical entity never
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
  parent_source_uid TEXT,
  parent_name TEXT,
  path_json TEXT,
  depth INTEGER,
  tags_json TEXT NOT NULL DEFAULT '{}',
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
  mp_id TEXT,
  total_climbs INTEGER,
  discipline_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS source_records_uid ON source_records(source_id, source_uid);
CREATE INDEX IF NOT EXISTS source_records_name ON source_records(name_norm);
CREATE INDEX IF NOT EXISTS source_records_pos ON source_records(lat, lon);
CREATE INDEX IF NOT EXISTS source_records_country ON source_records(country);
CREATE INDEX IF NOT EXISTS source_records_parent ON source_records(parent_source_uid);

CREATE TABLE IF NOT EXISTS canonical_entities (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  kind TEXT NOT NULL,
  lat REAL,
  lon REAL,
  country TEXT,
  region TEXT,
  parent_id TEXT,
  depth INTEGER,
  leaf INTEGER NOT NULL DEFAULT 0,
  hierarchy_status TEXT NOT NULL DEFAULT 'resolved',
  publication TEXT NOT NULL DEFAULT 'unconfirmed',
  verification_score REAL,
  source_count INTEGER NOT NULL DEFAULT 0,
  total_climbs INTEGER NOT NULL DEFAULT 0,
  mp_id TEXT,
  primary_source TEXT NOT NULL,
  primary_uid TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS canonical_entities_parent ON canonical_entities(parent_id);
CREATE INDEX IF NOT EXISTS canonical_entities_name ON canonical_entities(name_norm);
CREATE INDEX IF NOT EXISTS canonical_entities_country ON canonical_entities(country);
CREATE INDEX IF NOT EXISTS canonical_entities_pub ON canonical_entities(publication);

CREATE TABLE IF NOT EXISTS entity_names (
  entity_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  source_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entity_id, name_norm, source_id)
);

CREATE TABLE IF NOT EXISTS entity_disciplines (
  entity_id TEXT NOT NULL,
  discipline TEXT NOT NULL,
  source_id TEXT NOT NULL,
  evidence_count INTEGER,
  basis TEXT NOT NULL,
  PRIMARY KEY (entity_id, discipline, source_id)
);

CREATE TABLE IF NOT EXISTS entity_relationships (
  child_id TEXT NOT NULL,
  parent_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_child_uid TEXT,
  source_parent_uid TEXT,
  PRIMARY KEY (child_id, parent_id, source_id)
);

CREATE TABLE IF NOT EXISTS entity_sources (
  entity_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_uid TEXT NOT NULL,
  match_method TEXT NOT NULL,
  match_confidence REAL NOT NULL,
  distance_m REAL,
  first_seen TEXT,
  last_seen TEXT,
  PRIMARY KEY (entity_id, source_id, source_uid)
);
CREATE INDEX IF NOT EXISTS entity_sources_uid ON entity_sources(source_id, source_uid);

CREATE TABLE IF NOT EXISTS geometries (
  entity_id TEXT NOT NULL,
  source_id TEXT,
  kind TEXT,
  geojson TEXT,
  bbox_json TEXT,
  area_m2 REAL
);

CREATE TABLE IF NOT EXISTS external_links (
  entity_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_id TEXT NOT NULL,
  url TEXT,
  link_type TEXT,
  match_confidence REAL NOT NULL,
  last_checked_at TEXT,
  PRIMARY KEY (entity_id, provider, external_id)
);

CREATE TABLE IF NOT EXISTS verification_events (
  entity_id TEXT NOT NULL,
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

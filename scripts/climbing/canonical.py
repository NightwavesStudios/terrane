#!/usr/bin/env python3
"""Build the normalized climbing hierarchy from the raw source rows.

The store is rebuilt from raw rows on every run. That is safe because the raw
files are never edited and the source rows are the evidence: a rebuild cannot
lose a record, it can only re-derive the canonical view.
"""

from __future__ import annotations

import json
import os
import sqlite3
import time

from . import reconcile
from .common import (
    CACHE,
    DB_PATH,
    OPENBETA_RAW,
    OSM_RAW,
    ROOT,
    coord_ok,
    ensure_dirs,
    name_key,
    now,
    read_json,
    read_jsonl,
    slugify,
    stable_id,
    write_json,
)
from .geography import canonical_country

SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "schema.sql")

OB_DISCIPLINES = {
    "trad": "trad",
    "sport": "sport",
    "bouldering": "bouldering",
    "tr": "top_rope",
    "ice": "ice",
    "mixed": "mixed",
}


TABLES = (
    "match_candidates",
    "verification_events",
    "external_links",
    "geometries",
    "entity_sources",
    "entity_relationships",
    "entity_disciplines",
    "entity_names",
    "canonical_entities",
    "source_records",
    "import_runs",
    "data_sources",
    "meta",
)


def _connect(path: str = DB_PATH) -> sqlite3.Connection:
    ensure_dirs(CACHE)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    connection.executescript(open(SCHEMA_PATH, encoding="utf-8").read())
    # The working store is disposable and the raw rows are not. A schema change
    # rebuilds it instead of trying to migrate a cache.
    columns = {row[1] for row in connection.execute("PRAGMA table_info(canonical_entities)")}
    if columns and "total_climbs" not in columns:
        for table in TABLES:
            connection.execute(f"DROP TABLE IF EXISTS {table}")
        connection.executescript(open(SCHEMA_PATH, encoding="utf-8").read())
    return connection


def _reset(connection: sqlite3.Connection) -> None:
    for table in TABLES:
        if table in {"data_sources", "meta"}:
            continue
        connection.execute(f"DELETE FROM {table}")
    connection.commit()


def _registry() -> dict:
    payload = read_json(os.path.join(ROOT, "src", "data", "sources.json"), {"sources": []})
    return {row["id"]: row for row in payload.get("sources", [])}


def _register_sources(connection: sqlite3.Connection) -> None:
    registry = _registry()
    openbeta = registry.get("openbeta", {})
    osm = registry.get("osm_climbing", {})
    openbeta_meta = read_json(os.path.join(OPENBETA_RAW, "areas.meta.json"), {}) or {}
    osm_summary = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}
    rows = [
        (
            "openbeta",
            openbeta.get("name", "OpenBeta"),
            openbeta.get("licence", "CC0 1.0"),
            openbeta.get("licenceUrl", ""),
            openbeta.get("attribution", "OpenBeta contributors"),
            openbeta.get("terms", ""),
            openbeta.get("endpoint", "https://api.openbeta.io/graphql"),
            openbeta.get("cadence", "weekly"),
            f"areas-v1;api {openbeta_meta.get('areas', 0)} areas;{openbeta_meta.get('fetchedAt', '')}",
            openbeta_meta.get("fetchedAt"),
        ),
        (
            "osm_climbing",
            osm.get("name", "OpenStreetMap climbing features"),
            osm.get("licence", "ODbL 1.0"),
            osm.get("licenceUrl", "https://www.openstreetmap.org/copyright"),
            osm.get("attribution", "© OpenStreetMap contributors"),
            osm.get("terms", "ODbL 1.0: attribution, and share-alike for a derived database"),
            osm.get("endpoint", "https://download.geofabrik.de/"),
            osm.get("cadence", "weekly"),
            f"geofabrik;{osm_summary.get('parsed', 0)} extracts;{osm_summary.get('updatedAt', '')}",
            osm_summary.get("updatedAt"),
        ),
    ]
    connection.executemany(
        """
        INSERT OR REPLACE INTO data_sources
        (id, name, licence, licence_url, attribution, terms, endpoint, cadence, version, fetched_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows,
    )
    connection.commit()


# ── records ────────────────────────────────────────────────────────────────


def load_openbeta() -> list[dict]:
    records = []
    for row in read_jsonl(os.path.join(OPENBETA_RAW, "areas.ndjson")) or []:
        path = [str(token) for token in row.get("pathTokens") or [] if token]
        if not row.get("uuid") or not row.get("area_name") or not path:
            continue
        metadata = row.get("metadata") or {}
        aggregate = (row.get("aggregate") or {}).get("byDiscipline") or {}
        disciplines = {}
        for key, discipline in OB_DISCIPLINES.items():
            total = ((aggregate.get(key) or {}).get("total")) or 0
            if total > 0:
                disciplines[discipline] = {
                    "count": int(total),
                    "basis": f"openbeta:byDiscipline:{key}={int(total)}",
                }
        if metadata.get("isBoulder") and "bouldering" not in disciplines:
            disciplines["bouldering"] = {"count": 1, "basis": "openbeta:metadata:isBoulder"}
        depth = len(path)
        leaf = bool(metadata.get("leaf"))
        if depth == 1:
            kind = "country"
        elif depth == 2:
            kind = "region"
        elif leaf and metadata.get("isBoulder"):
            kind = "boulder"
        elif leaf:
            kind = "crag"
        else:
            kind = "area"
        records.append(
            {
                "source_id": "openbeta",
                "source_uid": str(row["uuid"]),
                "name": str(row["area_name"]).strip(),
                "name_norm": name_key(row["area_name"]),
                "kind": kind,
                "lat": metadata.get("lat"),
                "lon": metadata.get("lng"),
                "country": canonical_country(path[0]),
                "region": path[1] if depth > 1 else "",
                "path": path,
                "depth": depth,
                "parent_path": path[:-1],
                "parent_name": path[-2] if depth > 1 else "",
                "description": ((row.get("content") or {}).get("description") or "").strip(),
                "mp_id": str(metadata.get("mp_id") or "").strip(),
                "total_climbs": int(row.get("totalClimbs") or 0),
                "disciplines": disciplines,
                "leaf": leaf,
                "tags": {},
                "geometry": {"type": "Point", "coordinates": [metadata.get("lng"), metadata.get("lat")]}
                if coord_ok(metadata.get("lat"), metadata.get("lng"))
                else None,
                "geometry_kind": "point",
                "bbox": None,
                "source_url": "",
                "raw": row,
                "parent_source_uid": None,
                "source_timestamp": "",
                "osm_type": None,
                "osm_id": None,
            }
        )
    return records


def load_osm() -> tuple[list[dict], dict]:
    seen = {}
    duplicates = 0
    files = 0
    for name in sorted(os.listdir(OSM_RAW)) if os.path.isdir(OSM_RAW) else []:
        if not name.endswith(".ndjson") or name in {"plan.json", "state.json"}:
            continue
        files += 1
        for row in read_jsonl(os.path.join(OSM_RAW, name)) or []:
            uid = row.get("uid")
            if not uid:
                continue
            if uid in seen:
                duplicates += 1
                # Keep the row with more tags; ties keep the first.
                if len(row.get("tags") or {}) <= len(seen[uid].get("tags") or {}):
                    continue
            tags = {str(k): str(v) for k, v in (row.get("tags") or {}).items()}
            disciplines = {
                str(key): {"count": int(value.get("count") or 1), "basis": str(value.get("basis") or "")}
                for key, value in (row.get("disciplines") or {}).items()
            }
            seen[uid] = {
                "source_id": "osm_climbing",
                "source_uid": str(uid),
                "name": str(row.get("name") or "").strip(),
                "name_norm": name_key(row.get("name")),
                "kind": str(row.get("kind") or "crag"),
                "lat": row.get("lat"),
                "lon": row.get("lon"),
                "country": canonical_country(row.get("country")),
                "region": str(row.get("region") or ""),
                "path": [],
                "depth": 0,
                "parent_path": [],
                "parent_name": str(row.get("parentName") or ""),
                "parent_source_uid": str(row.get("parentUid") or "") or None,
                "description": str(row.get("description") or "").strip(),
                "mp_id": str(row.get("mpId") or "").strip(),
                "total_climbs": 0,
                "disciplines": disciplines,
                "leaf": str(row.get("kind")) in {"crag", "boulder"},
                "tags": tags,
                "geometry": row.get("geometry"),
                "geometry_kind": str(row.get("geometryKind") or ""),
                "bbox": row.get("bbox"),
                "source_url": str(row.get("sourceUrl") or ""),
                "raw": row,
                "source_timestamp": str(row.get("timestamp") or ""),
                "osm_type": str(row.get("osmType") or ""),
                "osm_id": row.get("osmId"),
            }
    return list(seen.values()), {"files": files, "features": len(seen), "duplicatesAcrossFiles": duplicates}


# ── canonical build ────────────────────────────────────────────────────────


def _insert_source_record(connection, record: dict) -> None:
    connection.execute(
        """
        INSERT OR REPLACE INTO source_records
        (record_key, source_id, source_uid, name, name_norm, kind, lat, lon, country, region,
         parent_source_uid, parent_name, path_json, depth, tags_json, description, source_url,
         raw_json, fetched_at, source_version, geometry_json, geometry_kind, bbox_json,
         osm_type, osm_id, mp_id, total_climbs, discipline_json, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        (
            f"{record['source_id']}:{record['source_uid']}",
            record["source_id"],
            record["source_uid"],
            record["name"],
            record["name_norm"],
            record["kind"],
            record.get("lat"),
            record.get("lon"),
            record.get("country") or "",
            record.get("region") or "",
            record.get("parent_source_uid"),
            record.get("parent_name") or "",
            json.dumps(record.get("path") or [], ensure_ascii=False),
            record.get("depth"),
            json.dumps(record.get("tags") or {}, ensure_ascii=False),
            record.get("description") or "",
            record.get("source_url") or "",
            json.dumps(record["raw"], ensure_ascii=False),
            now(),
            "areas-v1" if record["source_id"] == "openbeta" else "geofabrik",
            json.dumps(record.get("geometry"), ensure_ascii=False) if record.get("geometry") else None,
            record.get("geometry_kind"),
            json.dumps(record.get("bbox")) if record.get("bbox") else None,
            record.get("osm_type"),
            record.get("osm_id"),
            record.get("mp_id") or "",
            record.get("total_climbs") or 0,
            json.dumps(
                {key: value.get("count") for key, value in (record.get("disciplines") or {}).items()},
                ensure_ascii=False,
            ),
            now(),
        ),
    )


def _assign_slugs(entities: dict) -> None:
    used = set()
    ordered = sorted(
        (entity for entity in entities.values() if entity["name"]),
        key=lambda entity: (entity["name_norm"], entity["id"]),
    )
    for entity in ordered:
        base = slugify(entity["name"])
        slug = base
        suffix = 2
        while slug in used:
            slug = f"{base}-{suffix}"
            suffix += 1
        used.add(slug)
        entity["slug"] = slug
    for entity in entities.values():
        if not entity.get("slug"):
            entity["slug"] = f"unnamed-{entity['id'][:8]}"


def build() -> dict:
    ensure_dirs(CACHE, os.path.join(CACHE, "logs"))
    started = time.time()
    # Build into a side file and swap it in at the very end. A kill during a
    # build then leaves the previous complete store untouched, never a store
    # with half the rows.
    work_path = DB_PATH + ".building"
    if os.path.exists(work_path):
        os.remove(work_path)
    connection = _connect(work_path)
    _reset(connection)
    _register_sources(connection)

    openbeta_records = load_openbeta()
    osm_records, osm_counts = load_osm()
    for record in openbeta_records:
        _insert_source_record(connection, record)
    for record in osm_records:
        _insert_source_record(connection, record)

    matches, candidates, match_summary = reconcile.match(osm_records, openbeta_records)

    entities: dict[str, dict] = {}
    path_to_entity: dict[str, str] = {}
    source_uid_to_entity: dict[str, str] = {}

    # OpenBeta is the primary structure: it is the only source with a complete
    # named tree, so it becomes the skeleton every other source attaches to.
    for record in openbeta_records:
        entity_id = stable_id("openbeta", record["source_uid"])
        entity = {
            "id": entity_id,
            "name": record["name"],
            "name_norm": record["name_norm"],
            "kind": record["kind"],
            "lat": record["lat"],
            "lon": record["lon"],
            "country": record["country"],
            "region": record["region"],
            "parent_id": None,
            "depth": record["depth"],
            "leaf": 1 if record["leaf"] else 0,
            "hierarchy_status": "root" if record["depth"] == 1 else "resolved",
            "primary_source": "openbeta",
            "primary_uid": record["source_uid"],
            "sources": {"openbeta": record},
            "extra_sources": {},
            "disciplines": {},
            "description": record["description"],
            "mp_id": record["mp_id"],
            "total_climbs": record["total_climbs"],
            "path": record["path"],
        }
        entities[entity_id] = entity
        path_to_entity[" / ".join(record["path"])] = entity_id
        source_uid_to_entity[record["source_uid"]] = entity_id

    # OSM rows that matched an OpenBeta area enrich it instead of creating a
    # duplicate. Their own children are re-parented in the second pass below.
    absorbed: dict[str, str] = {}
    for osm in osm_records:
        row = matches.get(osm["source_uid"])
        if row:
            absorbed[osm["source_uid"]] = source_uid_to_entity[row["openbeta_uid"]]

    for record in osm_records:
        if record["source_uid"] in absorbed:
            continue
        entity_id = stable_id("osm_climbing", record["source_uid"])
        entity = {
            "id": entity_id,
            "name": record["name"],
            "name_norm": record["name_norm"],
            "kind": record["kind"],
            "lat": record["lat"],
            "lon": record["lon"],
            "country": record["country"],
            "region": record["region"],
            "parent_id": None,
            "depth": 0,
            "leaf": 1 if record["leaf"] else 0,
            "hierarchy_status": "unresolved",
            "primary_source": "osm_climbing",
            "primary_uid": record["source_uid"],
            "sources": {"osm_climbing": record},
            "extra_sources": {},
            "disciplines": {},
            "description": record["description"],
            "mp_id": record["mp_id"],
            "total_climbs": 0,
            "path": [],
        }
        entities[entity_id] = entity
        source_uid_to_entity[record["source_uid"]] = entity_id

    # Discipline evidence: the primary source plus every absorbed source.
    def add_disciplines(entity: dict) -> None:
        for source_id, record in entity["sources"].items():
            for discipline, evidence in (record.get("disciplines") or {}).items():
                key = (discipline, source_id)
                existing = entity["disciplines"].get(key)
                count = int(evidence.get("count") or 0)
                if existing is None or count > existing["count"]:
                    entity["disciplines"][key] = {
                        "count": count,
                        "basis": evidence.get("basis") or f"{source_id}:tag",
                    }

    for entity in entities.values():
        add_disciplines(entity)
    for osm in osm_records:
        target = absorbed.get(osm["source_uid"])
        if not target:
            continue
        entity = entities[target]
        entity["extra_sources"][osm["source_uid"]] = osm
        for discipline, evidence in (osm.get("disciplines") or {}).items():
            count = int(evidence.get("count") or 0)
            key = (discipline, "osm_climbing")
            existing = entity["disciplines"].get(key)
            if existing is None or count > existing["count"]:
                entity["disciplines"][key] = {
                    "count": count,
                    "basis": evidence.get("basis") or "osm_climbing:tag",
                }

    # Parent resolution. OpenBeta uses its path; OSM uses the relation member
    # link. An absorbed OSM parent becomes the OpenBeta entity that absorbed it.
    for entity in entities.values():
        if entity["primary_source"] != "openbeta":
            continue
        path = entity["path"]
        if len(path) <= 1:
            entity["parent_id"] = None
            entity["hierarchy_status"] = "root"
            continue
        parent_id = path_to_entity.get(" / ".join(path[:-1]))
        entity["parent_id"] = parent_id
        entity["hierarchy_status"] = "resolved" if parent_id else "unresolved"

    def osm_parent(record: dict) -> str | None:
        parent_uid = record.get("parent_source_uid")
        if not parent_uid:
            return None
        return absorbed.get(parent_uid) or source_uid_to_entity.get(parent_uid)

    for entity in entities.values():
        if entity["primary_source"] != "osm_climbing":
            continue
        parent_id = osm_parent(entity["sources"]["osm_climbing"])
        if parent_id == entity["id"]:
            parent_id = None
        entity["parent_id"] = parent_id
        entity["hierarchy_status"] = "resolved" if parent_id else "unresolved"

    # A child cannot be its own ancestor. A malformed source tree is reported,
    # not silently repaired by inventing a new parent.
    for entity in entities.values():
        seen = set()
        cursor = entity["parent_id"]
        broken = False
        while cursor:
            if cursor in seen or cursor == entity["id"]:
                broken = True
                break
            seen.add(cursor)
            parent = entities.get(cursor)
            cursor = parent["parent_id"] if parent else None
        if broken:
            entity["parent_id"] = None
            entity["hierarchy_status"] = "unresolved"

    # Depth from the resolved tree, not from the source's own numbering.
    for entity in entities.values():
        depth = 1
        cursor = entity["parent_id"]
        guard = 0
        while cursor and guard < 32:
            depth += 1
            parent = entities.get(cursor)
            cursor = parent["parent_id"] if parent else None
            guard += 1
        entity["depth"] = depth

    _assign_slugs(entities)

    created = now()
    for entity in entities.values():
        connection.execute(
            """
            INSERT INTO canonical_entities
            (id, slug, name, name_norm, kind, lat, lon, country, region, parent_id, depth, leaf,
             hierarchy_status, publication, verification_score, source_count, total_climbs, mp_id,
             primary_source, primary_uid, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                entity["id"],
                entity["slug"],
                entity["name"],
                entity["name_norm"],
                entity["kind"],
                entity["lat"],
                entity["lon"],
                entity["country"],
                entity["region"],
                entity["parent_id"],
                entity["depth"],
                1 if entity["leaf"] else 0,
                entity["hierarchy_status"],
                "unconfirmed",
                None,
                1 + len(entity["extra_sources"]),
                int(entity.get("total_climbs") or 0),
                entity.get("mp_id") or "",
                entity["primary_source"],
                entity["primary_uid"],
                created,
                created,
            ),
        )
        connection.execute(
            "INSERT OR REPLACE INTO entity_names VALUES (?,?,?,?,1)",
            (entity["id"], entity["name"], entity["name_norm"], entity["primary_source"]),
        )
        for discipline, (evidence) in entity["disciplines"].items():
            discipline_name, source_id = discipline
            connection.execute(
                "INSERT OR REPLACE INTO entity_disciplines VALUES (?,?,?,?,?)",
                (
                    entity["id"],
                    discipline_name,
                    source_id,
                    evidence["count"],
                    evidence["basis"],
                ),
            )
        if entity["parent_id"]:
            connection.execute(
                "INSERT OR REPLACE INTO entity_relationships VALUES (?,?,?,?,?,?)",
                (
                    entity["id"],
                    entity["parent_id"],
                    "parent",
                    entity["primary_source"],
                    entity["primary_uid"],
                    entities[entity["parent_id"]]["primary_uid"],
                ),
            )
        # Primary source row.
        record = entity["sources"][entity["primary_source"]]
        connection.execute(
            "INSERT OR REPLACE INTO entity_sources VALUES (?,?,?,?,?,?,?,?)",
            (
                entity["id"],
                entity["primary_source"],
                record["source_uid"],
                "primary",
                1.0,
                0.0,
                created,
                created,
            ),
        )
        for source_id, record in entity["extra_sources"].items():
            match = matches.get(record["source_uid"]) or {}
            connection.execute(
                "INSERT OR REPLACE INTO entity_sources VALUES (?,?,?,?,?,?,?,?)",
                (
                    entity["id"],
                    "osm_climbing",
                    record["source_uid"],
                    match.get("method") or "linked",
                    float(match.get("confidence") or 0.0),
                    (match.get("reasons") or {}).get("distance_m"),
                    created,
                    created,
                ),
            )
        geometry = record.get("geometry")
        if geometry:
            connection.execute(
                "INSERT INTO geometries VALUES (?,?,?,?,?,?)",
                (
                    entity["id"],
                    entity["primary_source"],
                    record.get("geometry_kind"),
                    json.dumps(geometry, ensure_ascii=False),
                    json.dumps(record.get("bbox")) if record.get("bbox") else None,
                    None,
                ),
            )
        for source_id, record in entity["extra_sources"].items():
            if record.get("geometry"):
                connection.execute(
                    "INSERT INTO geometries VALUES (?,?,?,?,?,?)",
                    (
                        entity["id"],
                        source_id,
                        record.get("geometry_kind"),
                        json.dumps(record["geometry"], ensure_ascii=False),
                        json.dumps(record.get("bbox")) if record.get("bbox") else None,
                        None,
                    ),
                )
        if entity["mp_id"]:
            connection.execute(
                "INSERT OR REPLACE INTO external_links VALUES (?,?,?,?,?,?,?)",
                (
                    entity["id"],
                    "mountain_project",
                    entity["mp_id"],
                    f"https://www.mountainproject.com/area/{entity['mp_id']}",
                    "area",
                    1.0,
                    created,
                ),
            )
        for source_id, record in list(entity["sources"].items()) + list(
            entity["extra_sources"].items()
        ):
            website = (record.get("tags") or {}).get("website") or (record.get("tags") or {}).get("url")
            if website and str(website).startswith("http"):
                connection.execute(
                    "INSERT OR REPLACE INTO external_links VALUES (?,?,?,?,?,?,?)",
                    (entity["id"], "official", website, website, "official", 1.0, created),
                )

    # Source-level parent links, including absorbed rows, so provenance is not
    # lost when a row does not become an entity of its own.
    for record in osm_records:
        child_id = absorbed.get(record["source_uid"]) or source_uid_to_entity.get(record["source_uid"])
        parent_uid = record.get("parent_source_uid")
        parent_id = (absorbed.get(parent_uid) if parent_uid else None) or (
            source_uid_to_entity.get(parent_uid) if parent_uid else None
        )
        if child_id and parent_id:
            connection.execute(
                "INSERT OR REPLACE INTO entity_relationships VALUES (?,?,?,?,?,?)",
                (child_id, parent_id, "parent", "osm_climbing", record["source_uid"], parent_uid),
            )

    for row in candidates:
        connection.execute(
            "INSERT OR REPLACE INTO match_candidates VALUES (?,?,?,?,?,?,?)",
            (
                row["a_key"],
                row["b_key"],
                row["score"],
                row["method"],
                row["decision"],
                json.dumps(row["reasons"], ensure_ascii=False),
                now(),
            ),
        )

    connection.execute(
        "INSERT INTO import_runs (stage, started_at, finished_at, status, detail_json) VALUES (?,?,?,?,?)",
        (
            "canonical",
            now(),
            now(),
            "ok",
            json.dumps(
                {
                    "entities": len(entities),
                    "openbeta": len(openbeta_records),
                    "osm": len(osm_records),
                    "osmAbsorbed": len(absorbed),
                    **{k: v for k, v in match_summary.items() if k != "updatedAt"},
                },
                ensure_ascii=False,
            ),
        ),
    )
    connection.commit()

    summary = {
        "entities": len(entities),
        "openbetaAreas": len(openbeta_records),
        "osmFeatures": len(osm_records),
        "osmAbsorbed": len(absorbed),
        "unresolvedHierarchy": sum(
            1 for entity in entities.values() if entity["hierarchy_status"] == "unresolved"
        ),
        "roots": sum(1 for entity in entities.values() if entity["hierarchy_status"] == "root"),
        "match": match_summary,
        "osmFiles": osm_counts,
        "seconds": round(time.time() - started, 1),
        "builtAt": now(),
    }
    write_json(os.path.join(CACHE, "canonical-summary.json"), summary)
    write_json(
        os.path.join(ROOT, "reports", "climbing", "match-candidates.json"),
        {"summary": match_summary, "candidates": candidates},
    )
    connection.close()
    os.replace(work_path, DB_PATH)
    # A closed WAL is checkpointed into the main file. Remove the side files so
    # a later connection cannot replay a log that belongs to another store.
    for suffix in ("-wal", "-shm"):
        for stale in (work_path + suffix, DB_PATH + suffix):
            if os.path.exists(stale):
                os.remove(stale)
    return summary

#!/usr/bin/env python3
"""Build canonical via ferrata routes from the raw source rows.

The canonical unit is a route. One `route=via_ferrata` relation is one route and
its member ways are absorbed. Free `highway=via_ferrata` ways join a route only
when their ends meet (25 m) and they agree on a name. A gap is never bridged.

The store is rebuilt from the raw rows on every run, so a build cannot lose a
record, it can only re-derive the canonical view.
"""

from __future__ import annotations

import json
import os
import sqlite3
import time
from collections import Counter, defaultdict

from . import sat
from .common import (
    CACHE,
    DB_PATH,
    OSM_RAW,
    REPORTS,
    ROOT,
    bbox_of,
    centroid,
    coord_ok,
    ensure_dirs,
    geometry_length_m,
    geometry_points,
    haversine_m,
    name_key,
    now,
    read_json,
    slugify,
    stable_id,
    write_json,
)
from .geography import canonical_country

SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "schema_ferrata.sql")
OSM_SOURCE = "osm_ferrata"

TABLES = (
    "match_candidates",
    "verification_events",
    "external_links",
    "route_geometry",
    "route_features",
    "route_attributes",
    "route_names",
    "entity_sources",
    "canonical_routes",
    "source_records",
    "country_coverage",
    "import_runs",
    "data_sources",
    "meta",
)


def _connect(path: str = DB_PATH) -> sqlite3.Connection:
    ensure_dirs(CACHE)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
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
    osm = registry.get("osm_ferrata", {})
    seed = registry.get("sat_trentino", {})
    osm_summary = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}
    rows = [
        (
            "osm_ferrata",
            osm.get("name", "OpenStreetMap via ferrata routes"),
            osm.get("licence", "ODbL 1.0"),
            osm.get("licenceUrl", "https://www.openstreetmap.org/copyright"),
            osm.get("attribution", "© OpenStreetMap contributors"),
            osm.get("terms", "ODbL 1.0: attribution, and share-alike for a derived database"),
            osm.get("endpoint", "https://download.geofabrik.de/"),
            osm.get("cadence", "weekly"),
            f"geofabrik;{osm_summary.get('parsed', 0)} extracts;{osm_summary.get('updatedAt', '')}",
            osm_summary.get("updatedAt"),
        ),
        (
            "sat_trentino",
            seed.get("name", "SAT Trentino vie ferrate"),
            seed.get("licence", "ODbL 1.0"),
            seed.get("licenceUrl", ""),
            seed.get("attribution", "© Società degli Alpinisti Tridentini (SAT)"),
            seed.get("terms", "ODbL 1.0: attribution, and share-alike for a derived database"),
            seed.get("endpoint", "https://www.sat.tn.it/sentieri/catasto/"),
            seed.get("cadence", "annual"),
            "seed;manual export of the official list",
            now(),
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


# ── source records ─────────────────────────────────────────────────────────


def _insert_source_record(connection, record: dict) -> None:
    connection.execute(
        """
        INSERT OR REPLACE INTO source_records
        (record_key, source_id, source_uid, name, name_norm, kind, lat, lon, country, region,
         group_name, tags_json, attributes_json, features_json, description, source_url,
         raw_json, fetched_at, source_version, geometry_json, geometry_kind, bbox_json,
         osm_type, osm_id, osm_version, osm_timestamp, osm_user, osm_changeset,
         parts, member_count, created_at)
        VALUES (:record_key, :source_id, :source_uid, :name, :name_norm, :kind, :lat, :lon,
                :country, :region, :group_name, :tags_json, :attributes_json, :features_json,
                :description, :source_url, :raw_json, :fetched_at, :source_version,
                :geometry_json, :geometry_kind, :bbox_json, :osm_type, :osm_id, :osm_version,
                :osm_timestamp, :osm_user, :osm_changeset, :parts, :member_count, :created_at)
        """,
        {
            "record_key": f"{record['source_id']}:{record['source_uid']}",
            "source_id": record["source_id"],
            "source_uid": record["source_uid"],
            "name": record.get("name") or "",
            "name_norm": record.get("name_norm") or "",
            "kind": record.get("kind") or "ferrata",
            "lat": record.get("lat"),
            "lon": record.get("lon"),
            "country": record.get("country") or "",
            "region": record.get("region") or "",
            "group_name": record.get("group_name") or "",
            "tags_json": json.dumps(record.get("tags") or {}, ensure_ascii=False),
            "attributes_json": json.dumps(record.get("attributes") or {}, ensure_ascii=False),
            "features_json": json.dumps(record.get("features") or [], ensure_ascii=False),
            "description": record.get("description") or "",
            "source_url": record.get("source_url") or "",
            "raw_json": json.dumps(record.get("raw") or {}, ensure_ascii=False),
            "fetched_at": now(),
            "source_version": record.get("source_version") or "geofabrik",
            "geometry_json": json.dumps(record.get("geometry"), ensure_ascii=False)
            if record.get("geometry")
            else None,
            "geometry_kind": record.get("geometry_kind"),
            "bbox_json": json.dumps(record.get("bbox")) if record.get("bbox") else None,
            "osm_type": record.get("osm_type"),
            "osm_id": record.get("osm_id"),
            "osm_version": record.get("osm_version"),
            "osm_timestamp": record.get("osm_timestamp"),
            "osm_user": record.get("osm_user"),
            "osm_changeset": record.get("osm_changeset"),
            "parts": record.get("parts") or 0,
            "member_count": record.get("member_count") or 0,
            "created_at": now(),
        },
    )


def _record_of(row: dict) -> dict:
    return {
        "source_id": row.get("src") or OSM_SOURCE,
        "source_uid": str(row.get("uid") or ""),
        "name": str(row.get("name") or "").strip(),
        "name_norm": name_key(row.get("name")),
        "kind": str(row.get("kind") or "ferrata"),
        "lat": row.get("lat"),
        "lon": row.get("lon"),
        "country": canonical_country(row.get("country")),
        "region": str(row.get("region") or ""),
        "group_name": str(row.get("groupName") or ""),
        "tags": row.get("tags") or {},
        "attributes": row.get("attributes") or {},
        "features": row.get("features") or [],
        "description": str(row.get("description") or ""),
        "source_url": str(row.get("sourceUrl") or ""),
        "raw": row,
        "source_version": "geofabrik" if (row.get("src") or OSM_SOURCE) == OSM_SOURCE else "seed",
        "geometry": row.get("geometry"),
        "geometry_kind": row.get("geometryKind"),
        "bbox": row.get("bbox"),
        "osm_type": row.get("osmType"),
        "osm_id": row.get("osmId"),
        "osm_version": row.get("version"),
        "osm_timestamp": row.get("timestamp"),
        "osm_user": row.get("user"),
        "osm_changeset": row.get("changeset"),
        "parts": row.get("parts") or 0,
        "member_count": row.get("memberCount") or 0,
    }


# ── grouping free ways into one route ─────────────────────────────────────


def _endpoints(geometry):
    kind = (geometry or {}).get("type")
    coords = (geometry or {}).get("coordinates") or []
    if kind == "LineString" and len(coords) >= 2:
        return [coords[0], coords[-1]]
    if kind == "MultiLineString" and coords:
        first, last = coords[0], coords[-1]
        if first and last:
            return [first[0], last[-1]]
    if kind == "Point" and coords:
        return [coords, coords]
    return []


def _name_compatible(a: dict, b: dict) -> bool:
    left = a.get("name_norm") or name_key(a.get("name"))
    right = b.get("name_norm") or name_key(b.get("name"))
    if left and right:
        return left == right
    return True


def _union_groups(ways: list) -> list:
    """Union-find over ways whose ends meet within 25 m and whose names agree."""
    parent = list(range(len(ways)))

    def find(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    def union(a, b):
        root_a, root_b = find(a), find(b)
        if root_a != root_b:
            parent[root_b] = root_a

    buckets = defaultdict(list)
    for index, way in enumerate(ways):
        for lat, lon in _endpoints(way.get("geometry")):
            if not coord_ok(lat, lon):
                continue
            buckets[(round(lat * 10000), round(lon * 10000))].append((lat, lon, index))

    for index, way in enumerate(ways):
        for lat, lon in _endpoints(way.get("geometry")):
            if not coord_ok(lat, lon):
                continue
            gx, gy = round(lon * 10000), round(lat * 10000)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for other_lat, other_lon, other in buckets.get((gy + dy, gx + dx), []):
                        if other <= index:
                            continue
                        if haversine_m((lon, lat), (other_lon, other_lat)) > 25:
                            continue
                        if not _name_compatible(way, ways[other]):
                            continue
                        union(index, other)

    grouped = defaultdict(list)
    for index in range(len(ways)):
        grouped[find(index)].append(ways[index])
    return list(grouped.values())


def _merge_attributes(members: list) -> dict:
    merged = {}
    values = defaultdict(Counter)
    for member in members:
        for key, item in (member.get("attributes") or {}).items():
            if not isinstance(item, dict) or item.get("value") in (None, ""):
                continue
            values[key][json.dumps(item, ensure_ascii=False, sort_keys=True)] += 1
    for key, counter in values.items():
        merged[key] = json.loads(counter.most_common(1)[0][0])
    return merged


def _merge_ways(members: list) -> dict:
    """One route from continuous ways that share a name."""
    names = Counter(
        member.get("name", "").strip() for member in members if member.get("name")
    )
    name = names.most_common(1)[0][0] if names else ""
    alt = sorted({item for item in names if item and item != name})
    countries = Counter(member.get("country") for member in members if member.get("country"))
    regions = Counter(member.get("region") for member in members if member.get("region"))
    lines = []
    for member in members:
        geometry = member.get("geometry") or {}
        if geometry.get("type") == "LineString":
            lines.append(geometry["coordinates"])
        elif geometry.get("type") == "MultiLineString":
            lines.extend(geometry["coordinates"])
    if len(lines) == 1:
        geometry = {"type": "LineString", "coordinates": lines[0]}
        geometry_kind = "line"
    elif lines:
        geometry = {"type": "MultiLineString", "coordinates": lines}
        geometry_kind = "multiline"
    else:
        return {}
    points = geometry_points(geometry)
    lat, lon = centroid(points)
    if not coord_ok(lat, lon):
        return {}
    primary = max(
        members, key=lambda member: len(geometry_points(member.get("geometry")))
    )
    tags = {}
    for member in members:
        for key, value in (member.get("tags") or {}).items():
            tags.setdefault(key, value)
    features = sorted(
        {item for member in members for item in member.get("features") or []}
    )
    return {
        "src": OSM_SOURCE,
        "uid": primary["uid"],
        "osmType": primary.get("osmType"),
        "osmId": primary.get("osmId"),
        "version": primary.get("version"),
        "timestamp": primary.get("timestamp"),
        "user": primary.get("user"),
        "changeset": primary.get("changeset"),
        "kind": "ferrata",
        "name": name,
        "altName": "; ".join(alt),
        "lat": lat,
        "lon": lon,
        "country": countries.most_common(1)[0][0] if countries else "",
        "region": regions.most_common(1)[0][0] if regions else "",
        "tags": tags,
        "geometry": geometry,
        "geometryKind": geometry_kind,
        "bbox": bbox_of(points),
        "parts": len(lines),
        "memberCount": len(members),
        "memberUids": [member["uid"] for member in members],
        "parentUid": None,
        "features": features,
        "attributes": _merge_attributes(members),
        "evidence": sorted(
            {item for member in members for item in member.get("evidence") or []}
        ),
        "description": next(
            (member.get("description") for member in members if member.get("description")),
            "",
        ),
        "website": next(
            (member.get("website") for member in members if member.get("website")), ""
        ),
        "sourceUrl": primary.get("sourceUrl"),
        "lengthM": round(geometry_length_m(geometry), 1),
    }


def _line_parts(geometry) -> list:
    if not isinstance(geometry, dict):
        return []
    kind = geometry.get("type")
    if kind == "LineString":
        return [geometry.get("coordinates") or []]
    if kind == "MultiLineString":
        return list(geometry.get("coordinates") or [])
    return []


def _merge_candidates(members: list) -> dict:
    """One row for one named route that a source mapped in more than one piece.

    The parts stay apart: no end is moved and no gap is closed. Only the row is
    shared, because two rows with the same name at one place are one route.
    """
    ordered = sorted(
        members,
        key=lambda row: (-len(geometry_points(row.get("geometry"))), str(row.get("uid"))),
    )
    primary = dict(ordered[0])
    parts = []
    points = []
    for member in ordered:
        parts.extend(_line_parts(member.get("geometry")))
        points.extend(geometry_points(member.get("geometry")))
    if len(parts) == 1:
        geometry = {"type": "LineString", "coordinates": parts[0]}
        geometry_kind = "line"
    elif parts:
        geometry = {"type": "MultiLineString", "coordinates": parts}
        geometry_kind = "multiline"
    else:
        geometry = primary.get("geometry")
        geometry_kind = primary.get("geometryKind") or "point"
    lat, lon = centroid(points) if points else (primary.get("lat"), primary.get("lon"))
    tags = {}
    for member in ordered:
        for key, value in (member.get("tags") or {}).items():
            tags.setdefault(key, value)
    countries = Counter(member.get("country") for member in ordered if member.get("country"))
    regions = Counter(member.get("region") for member in ordered if member.get("region"))
    member_uids = []
    for member in ordered:
        for uid in [member.get("uid")] + list(member.get("memberUids") or []):
            if uid and uid not in member_uids:
                member_uids.append(uid)
    alt = sorted(
        {
            member.get("name")
            for member in ordered[1:]
            if member.get("name") and member.get("name") != primary.get("name")
        }
    )
    primary.update(
        {
            "name": primary.get("name") or next(
                (member.get("name") for member in ordered[1:] if member.get("name")), ""
            ),
            "altName": "; ".join(alt),
            "lat": lat,
            "lon": lon,
            "country": countries.most_common(1)[0][0] if countries else "",
            "region": regions.most_common(1)[0][0] if regions else "",
            "tags": tags,
            "geometry": geometry,
            "geometryKind": geometry_kind,
            "bbox": bbox_of(points) if points else primary.get("bbox"),
            "parts": len(parts) or 1,
            "memberCount": sum(int(member.get("memberCount") or 0) for member in ordered)
            or len(ordered),
            "memberUids": member_uids,
            "features": sorted({item for member in ordered for item in member.get("features") or []}),
            "attributes": _merge_attributes(ordered),
            "evidence": sorted(
                {item for member in ordered for item in member.get("evidence") or []}
            ),
            "description": next(
                (member.get("description") for member in ordered if member.get("description")), ""
            ),
            "website": next(
                (member.get("website") for member in ordered if member.get("website")), ""
            ),
            "lengthM": round(geometry_length_m(geometry), 1) if geometry else None,
        }
    )
    return primary


def merge_same_place(candidates: list) -> tuple:
    """Collapse same-name rows in one 100 m cell onto one route.

    A mapper who leaves a gap between two sections of one ferrata, or a route
    that two extracts both carry, otherwise becomes two published rows with the
    same name at the same place. The parts of the survivor still never join.
    """
    groups = defaultdict(list)
    for index, candidate in enumerate(candidates):
        key = name_key(candidate.get("name"))
        if not key or not coord_ok(candidate.get("lat"), candidate.get("lon")):
            groups[("single", index)].append(index)
            continue
        cell = (
            key,
            canonical_country(candidate.get("country")),
            round(candidate["lat"] * 1000),
            round(candidate["lon"] * 1000),
        )
        groups[cell].append(index)
    kept = []
    merged = 0
    for key in sorted(groups, key=lambda item: str(item)):
        indexes = groups[key]
        if len(indexes) == 1:
            kept.append(candidates[indexes[0]])
            continue
        kept.append(_merge_candidates([candidates[index] for index in indexes]))
        merged += len(indexes) - 1
    return kept, merged


def candidates_of(rows: list) -> tuple:
    relations = [row for row in rows if row.get("osmType") == "relation"]
    ways = [row for row in rows if row.get("osmType") == "way"]
    nodes = [row for row in rows if row.get("osmType") == "node"]
    way_uids = {way["uid"] for way in ways}
    absorbed = set()
    for relation in relations:
        for uid in relation.get("memberUids") or []:
            if uid in way_uids:
                absorbed.add(uid)
    free = [way for way in ways if way["uid"] not in absorbed]
    grouped = [
        candidate
        for candidate in (_merge_ways(group) for group in _union_groups(free))
        if candidate
    ]
    candidates = list(relations) + grouped + list(nodes)
    return candidates, {
        "relations": len(relations),
        "freeWays": len(free),
        "absorbedWays": len(absorbed),
        "groups": len(grouped),
        "nodes": len(nodes),
    }


# ── matching a second source onto a route ──────────────────────────────────


def match_other(candidates: list, others: list) -> tuple:
    """Attach each non-OSM row to at most one OSM route, conservatively."""
    from rapidfuzz import fuzz

    by_key = defaultdict(list)
    by_country = defaultdict(list)
    for candidate in candidates:
        if candidate.get("name_norm"):
            by_key[(candidate.get("country"), candidate["name_norm"])].append(candidate)
        if coord_ok(candidate.get("lat"), candidate.get("lon")):
            by_country[candidate.get("country")].append(candidate)

    matches = {}
    decisions = []
    for other in others:
        pool = list(by_key.get((other.get("country"), name_key(other.get("name"))), []))
        for candidate in by_country.get(other.get("country"), []):
            if candidate not in pool:
                pool.append(candidate)
        best = None
        for candidate in pool:
            if not coord_ok(candidate.get("lat"), candidate.get("lon")):
                continue
            distance = haversine_m(
                (other["lon"], other["lat"]), (candidate["lon"], candidate["lat"])
            )
            if distance > 2000:
                continue
            ratio = fuzz.token_set_ratio(
                name_key(other.get("name")), candidate.get("name_norm") or ""
            )
            score = 0.55 * (ratio / 100.0) + 0.45 * max(0.0, 1.0 - distance / 2000.0)
            if best is None or score > best["score"]:
                best = {
                    "candidate": candidate,
                    "score": round(score, 4),
                    "distance": round(distance, 1),
                    "ratio": round(ratio, 1),
                }
        if best is None:
            continue
        same_name = (best["candidate"].get("name_norm") or "") == name_key(other.get("name"))
        if same_name and best["distance"] <= 800:
            decision, method, confidence = "auto", "exact_name_distance", 0.95
        elif best["ratio"] >= 92 and best["distance"] <= 300:
            decision, method, confidence = "auto", "similar_name_distance", 0.90
        elif best["score"] >= 0.82 and best["distance"] <= 1500:
            decision, method, confidence = "review", "score_review", best["score"]
        else:
            decision, method, confidence = "separate", "score_below_threshold", best["score"]
        decisions.append(
            {
                "a_key": f"{other.get('src')}:{other.get('uid')}",
                "b_key": f"{OSM_SOURCE}:{best['candidate']['uid']}",
                "score": best["score"],
                "method": method,
                "decision": decision,
                "reasons": {
                    "distance_m": best["distance"],
                    "name_ratio": best["ratio"],
                    "other_name": other.get("name"),
                    "osm_name": best["candidate"].get("name"),
                    "country": other.get("country"),
                },
            }
        )
        if decision == "auto":
            matches[other["uid"]] = {
                "candidate_uid": best["candidate"]["uid"],
                "method": method,
                "confidence": confidence,
                "distance": best["distance"],
            }
    return matches, decisions


# ── slugs and entities ────────────────────────────────────────────────────


def _assign_slugs(entities: list) -> None:
    used = set()
    ordered = sorted(
        (entity for entity in entities if entity["name"]),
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
    for entity in entities:
        if not entity.get("slug"):
            entity["slug"] = f"unnamed-{entity['id'][:8]}"
            used.add(entity["slug"])


def _attributes_of(row: dict) -> dict:
    return {
        key: item
        for key, item in (row.get("attributes") or {}).items()
        if isinstance(item, dict)
    }


def _attribute_value(attributes: dict, key: str):
    item = attributes.get(key) or {}
    value = item.get("value")
    return value if value not in (None, "") else None


def _new_entity(row: dict, source_id: str) -> dict:
    entity = {
        "id": stable_id(source_id, row["uid"]),
        "name": row.get("name") or "",
        "name_norm": name_key(row.get("name")),
        "country": canonical_country(row.get("country")),
        "region": row.get("region") or "",
        "group_name": row.get("groupName") or "",
        "lat": row.get("lat"),
        "lon": row.get("lon"),
        "primary_source": source_id,
        "primary_uid": row["uid"],
        "candidate": row,
        "members": [row],
        "attributes": _attributes_of(row),
        "features": set(row.get("features") or []),
        "evidence": set(row.get("evidence") or []),
        "links": [],
        "names": {row.get("name")} if row.get("name") else set(),
        "sources": [
            {
                "source_id": source_id,
                "source_uid": row["uid"],
                "method": "primary",
                "confidence": 1.0,
                "distance": 0.0,
            }
        ],
    }
    if row.get("website"):
        entity["links"].append(
            {
                "provider": "website",
                "external_id": row["website"],
                "url": row["website"],
                "link_type": "website",
            }
        )
    return entity


def build() -> dict:
    ensure_dirs(CACHE, REPORTS)
    started = time.time()
    work_path = DB_PATH + ".building"
    if os.path.exists(work_path):
        os.remove(work_path)
    connection = _connect(work_path)
    _reset(connection)
    _register_sources(connection)

    from . import osm

    osm_rows, load_counts = osm.load_raw_rows()
    other_rows = sat.load_rows()
    rows = list(osm_rows) + list(other_rows)
    for row in rows:
        _insert_source_record(connection, _record_of(row))

    candidates, counts = candidates_of(osm_rows)
    candidates, merged_same_place = merge_same_place(candidates)
    counts["mergedSamePlace"] = merged_same_place
    matches, decisions = match_other(candidates, other_rows)

    entities = [_new_entity(candidate, OSM_SOURCE) for candidate in candidates]
    by_uid = {entity["primary_uid"]: entity for entity in entities}
    merged = 0
    for other in other_rows:
        match = matches.get(other["uid"])
        target = by_uid.get(match["candidate_uid"]) if match else None
        if target is None:
            entities.append(_new_entity(other, other.get("src")))
            continue
        merged += 1
        target["sources"].append(
            {
                "source_id": other.get("src"),
                "source_uid": other["uid"],
                "method": match["method"],
                "confidence": match["confidence"],
                "distance": match["distance"],
            }
        )
        target["members"].append(other)
        for key, item in _attributes_of(other).items():
            target["attributes"].setdefault(key, item)
        target["features"].update(other.get("features") or [])
        target["evidence"].update(other.get("evidence") or [])
        if other.get("name"):
            target["names"].add(other["name"])
        if other.get("website"):
            target["links"].append(
                {
                    "provider": "website",
                    "external_id": other["website"],
                    "url": other["website"],
                    "link_type": "website",
                }
            )

    _assign_slugs(entities)

    for entity in entities:
        candidate = entity["candidate"]
        attributes = entity["attributes"]
        geometry = candidate.get("geometry")
        length = _attribute_value(attributes, "lengthM")
        connection.execute(
            """
            INSERT INTO canonical_routes
            (id, slug, name, name_norm, country, region, group_name, lat, lon, publication,
             verification_score, source_count, primary_source, primary_uid, evidence_json,
             grade_raw, grade_system, length_m, equipped_length_m, elevation_gain_m,
             high_point_m, duration_min, approach_min, descent_text, season, access, status,
             construction, description, operator, fee, geometry_json, bbox_json, parts,
             member_count, created_at, updated_at)
            VALUES (:id, :slug, :name, :name_norm, :country, :region, :group_name, :lat, :lon,
                    'unconfirmed', NULL, :source_count, :primary_source, :primary_uid,
                    :evidence_json, :grade_raw, :grade_system, :length_m, :equipped_length_m,
                    :elevation_gain_m, :high_point_m, :duration_min, :approach_min,
                    :descent_text, :season, :access, :status, :construction, :description,
                    :operator, :fee, :geometry_json, :bbox_json, :parts, :member_count,
                    :created_at, :updated_at)
            """,
            {
                "id": entity["id"],
                "slug": entity["slug"],
                "name": entity["name"],
                "name_norm": entity["name_norm"],
                "country": entity["country"],
                "region": entity["region"],
                "group_name": entity["group_name"],
                "lat": entity["lat"],
                "lon": entity["lon"],
                "source_count": len({row["source_id"] for row in entity["sources"]}),
                "primary_source": entity["primary_source"],
                "primary_uid": entity["primary_uid"],
                "evidence_json": json.dumps(sorted(entity["evidence"]), ensure_ascii=False),
                "grade_raw": _attribute_value(attributes, "gradeRaw"),
                "grade_system": _attribute_value(attributes, "gradeSystem"),
                "length_m": length if length is not None else candidate.get("lengthM"),
                "equipped_length_m": _attribute_value(attributes, "equippedLengthM"),
                "elevation_gain_m": _attribute_value(attributes, "elevationGainM"),
                "high_point_m": _attribute_value(attributes, "highPointM"),
                "duration_min": _attribute_value(attributes, "durationMin"),
                "approach_min": _attribute_value(attributes, "approachMin"),
                "descent_text": _attribute_value(attributes, "descent"),
                "season": _attribute_value(attributes, "season"),
                "access": _attribute_value(attributes, "access"),
                "status": _attribute_value(attributes, "status"),
                "construction": _attribute_value(attributes, "construction"),
                "description": candidate.get("description") or "",
                "operator": _attribute_value(attributes, "operator"),
                "fee": _attribute_value(attributes, "fee"),
                "geometry_json": json.dumps(geometry, ensure_ascii=False) if geometry else None,
                "bbox_json": json.dumps(candidate.get("bbox"))
                if candidate.get("bbox")
                else None,
                "parts": candidate.get("parts") or 1,
                "member_count": max(
                    [member.get("memberCount") or 0 for member in entity["members"]]
                    + [len(entity["members"])]
                ),
                "created_at": now(),
                "updated_at": now(),
            },
        )
        for name in sorted(item for item in entity["names"] if item):
            connection.execute(
                "INSERT OR IGNORE INTO route_names (route_id, name, name_norm, source_id, is_primary) VALUES (?,?,?,?,?)",
                (
                    entity["id"],
                    name,
                    name_key(name),
                    entity["primary_source"],
                    1 if name == entity["name"] else 0,
                ),
            )
        for key, item in attributes.items():
            if item.get("value") in (None, ""):
                continue
            connection.execute(
                "INSERT OR IGNORE INTO route_attributes (route_id, key, value, unit, basis, source_id) VALUES (?,?,?,?,?,?)",
                (
                    entity["id"],
                    key,
                    str(item.get("value")),
                    str(item.get("unit") or ""),
                    str(item.get("basis") or ""),
                    entity["primary_source"],
                ),
            )
        for feature in sorted(entity["features"]):
            connection.execute(
                "INSERT OR IGNORE INTO route_features (route_id, feature, source_id, basis) VALUES (?,?,?,?)",
                (entity["id"], feature, entity["primary_source"], f"osm:{feature}"),
            )
        connection.execute(
            "INSERT INTO route_geometry (route_id, source_id, geojson, bbox_json, length_m, points) VALUES (?,?,?,?,?,?)",
            (
                entity["id"],
                entity["primary_source"],
                json.dumps(geometry, ensure_ascii=False) if geometry else None,
                json.dumps(candidate.get("bbox")) if candidate.get("bbox") else None,
                candidate.get("lengthM") or geometry_length_m(geometry),
                len(geometry_points(geometry)),
            ),
        )
        for source in entity["sources"]:
            connection.execute(
                "INSERT OR REPLACE INTO entity_sources (route_id, source_id, source_uid, match_method, match_confidence, distance_m) VALUES (?,?,?,?,?,?)",
                (
                    entity["id"],
                    source["source_id"],
                    source["source_uid"],
                    source["method"],
                    source["confidence"],
                    source["distance"],
                ),
            )
        for link in entity["links"]:
            connection.execute(
                "INSERT OR REPLACE INTO external_links (route_id, provider, external_id, url, link_type, match_confidence, last_checked_at) VALUES (?,?,?,?,?,?,?)",
                (
                    entity["id"],
                    link["provider"],
                    link["external_id"],
                    link["url"],
                    link["link_type"],
                    1.0,
                    now(),
                ),
            )

    for decision in decisions:
        connection.execute(
            "INSERT OR REPLACE INTO match_candidates (a_key, b_key, score, method, decision, reasons_json, created_at) VALUES (?,?,?,?,?,?,?)",
            (
                decision["a_key"],
                decision["b_key"],
                decision["score"],
                decision["method"],
                decision["decision"],
                json.dumps(decision["reasons"], ensure_ascii=False),
                now(),
            ),
        )

    connection.commit()
    connection.close()
    os.replace(work_path, DB_PATH)
    summary = {
        "entities": len(entities),
        "openstreetmap": counts,
        "otherRows": len(other_rows),
        "mergedOther": merged,
        "matchDecisions": len(decisions),
        "duplicatesAcrossFiles": load_counts["duplicates"],
        "files": load_counts["files"],
        "seconds": round(time.time() - started, 1),
    }
    write_json(os.path.join(REPORTS, "build.json"), summary)
    return summary

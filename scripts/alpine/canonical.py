#!/usr/bin/env python3
"""Canonical alpine objectives: identity, evidence, score, tier, routes.

The store is rebuilt from the raw caches on every run, so a bug in this file
can only change the derived view, never the evidence.

Scoring is evidence-based. No criterion is read from height alone:

  environment  25  a glacier within 2 km or 5 km, or alpine/ice/mixed climbs
                   recorded in the area, or an attached alpine route;
  technical    30  a stated route grade, an alpine route, an alpine or
                   ice/mixed area total, or a documented first ascent on
                   glaciated terrain;
  documented   20  a first-ascent statement, an English Wikipedia article,
                   prominence and elevation stated;
  credibility  15  Wikidata as the base, plus a citable article, plus OpenBeta;
  independent  10  topographic prominence and isolation.

Hard exclusions run before any score. A score never overrides a missing name,
a missing coordinate or an undocumented feature.
"""

from __future__ import annotations

import json
import math
import os
import sqlite3
import time

from . import openbeta, units, wikidata
from .common import (
    DB_PATH,
    OUT_DIR,
    REPORTS,
    ROOT,
    coord_ok,
    ensure_dirs,
    haversine_m,
    name_key,
    now,
    read_json,
    slugify,
    stable_id,
    write_json,
)

SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "schema.sql")

TABLES = (
    "match_candidates",
    "verification_events",
    "route_geometries",
    "external_links",
    "entity_sources",
    "qualification_assessments",
    "mountain_relationships",
    "mountain_ranges",
    "alpine_route_variants",
    "alpine_routes",
    "alpine_objectives",
    "source_records",
    "import_runs",
    "data_sources",
    "meta",
)


def _connect(path: str = DB_PATH) -> sqlite3.Connection:
    ensure_dirs(os.path.dirname(path))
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
    index = read_json(os.path.join(ROOT, ".cache", "alpine", "raw", "wikidata", "index.json"), {}) or {}
    rows = []
    for source_id in ("wikidata", "openbeta"):
        row = registry.get(source_id, {})
        if not row:
            continue
        if source_id == "wikidata":
            version = f"sparql;{sum((item.get('rows') or 0) for item in (index.get('datasets') or {}).values())} rows"
        else:
            version = "cached areas + parquet is_alpine"
        rows.append(
            (
                source_id,
                row.get("name", source_id),
                row.get("licence", ""),
                row.get("licenceUrl", ""),
                row.get("attribution", ""),
                row.get("terms", ""),
                row.get("endpoint", ""),
                row.get("cadence", ""),
                version,
                now(),
            )
        )
    connection.executemany(
        """
        INSERT OR REPLACE INTO data_sources
        (id, name, licence, licence_url, attribution, terms, endpoint, cadence, version, fetched_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        """,
        rows,
    )
    connection.commit()


# ── evidence maps ─────────────────────────────────────────────────────────


def _glacier_grid() -> tuple[dict, int]:
    """Glacier points in 0.05° cells, so a close lookup is nine cell reads."""
    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    rows = wikidata.load("glacier", 4)
    for _qid, _name, lon, lat in rows:
        if lat is None or lon is None:
            continue
        cell = (int(math.floor(lat / 0.05)), int(math.floor(lon / 0.05)))
        grid.setdefault(cell, []).append((lat, lon))
    return grid, len(rows)


def _nearest_glacier_m(grid: dict, lat: float, lon: float) -> float | None:
    if lat is None or lon is None:
        return None
    ci, cj = int(math.floor(lat / 0.05)), int(math.floor(lon / 0.05))
    best = None
    for i in range(ci - 1, ci + 2):
        for j in range(cj - 1, cj + 2):
            for glat, glon in grid.get((i, j), ()):
                distance = haversine_m((lon, lat), (glon, glat))
                if best is None or distance < best:
                    best = distance
    return best


def _alpine_range_names() -> list[str]:
    """Read the reviewable range list. It is a classification, not a source fact."""
    payload = read_json(os.path.join(os.path.dirname(__file__), "alpine-ranges.json"), {}) or {}
    return [str(name).lower() for name in payload.get("ranges") or []]


def _in_alpine_range(range_name: str, names: list[str]) -> bool:
    if not range_name:
        return False
    text = str(range_name).lower()
    return any(fragment in text for fragment in names)


def _area_index(areas: list[dict]):
    """OpenBeta areas by name, and a small grid for a distance check."""
    by_name: dict[str, list[dict]] = {}
    grid: dict[tuple[int, int], list[dict]] = {}
    for row in areas:
        key = name_key(row.get("name"))
        if key:
            by_name.setdefault(key, []).append(row)
        lat, lon = row.get("lat"), row.get("lon")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            cell = (int(math.floor(lat / 0.05)), int(math.floor(lon / 0.05)))
            grid.setdefault(cell, []).append(row)
    return by_name, grid


def _area_evidence(by_name, grid, name: str, lat: float, lon: float) -> dict | None:
    """The nearest area that shares the name, within 10 km."""
    candidates = list(by_name.get(name_key(name), []))
    if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
        ci, cj = int(math.floor(lat / 0.05)), int(math.floor(lon / 0.05))
        for i in range(ci - 1, ci + 2):
            for j in range(cj - 1, cj + 2):
                candidates.extend(grid.get((i, j), []))
    best = None
    best_m = None
    seen = set()
    for row in candidates:
        uid = row.get("uid")
        if uid in seen:
            continue
        seen.add(uid)
        rlat, rlon = row.get("lat"), row.get("lon")
        if not isinstance(rlat, (int, float)) or not isinstance(rlon, (int, float)):
            distance = 0.0
        else:
            distance = haversine_m((lon, lat), (rlon, rlat)) if coord_ok(lat, lon) else 0.0
        if distance > 10000:
            continue
        if best_m is None or distance < best_m:
            best, best_m = row, distance
    return best


def _terrane_places() -> dict:
    """Existing summit rows, keyed by Wikidata id. Read-only."""
    places: dict[str, dict] = {}
    root = os.path.join(ROOT, "src", "data")
    atlas = read_json(os.path.join(root, "atlas.json"), []) or []
    for row in atlas:
        if row.get("type") not in {"peak", "volcano"}:
            continue
        qid = str(row.get("wd") or "")
        if qid:
            places[qid] = {
                "slug": row.get("slug"),
                "name": row.get("name"),
                "elevation": row.get("elevation"),
                "band": "atlas",
            }
    for name in ("reach.json", "reach-more.json"):
        payload = read_json(os.path.join(root, name), {}) or {}
        kinds = payload.get("kinds") or []
        for item in payload.get("items") or []:
            try:
                lat, lon, kind_index, _band, label, elevation, qid, slug = item
            except (TypeError, ValueError):
                continue
            kind = kinds[kind_index] if kind_index < len(kinds) else ""
            if not qid or kind not in {"peak", "volcano"}:
                continue
            places.setdefault(
                str(qid),
                {
                    "slug": slug,
                    "name": label,
                    "elevation": elevation,
                    "band": "reach",
                },
            )
    return places


# ── scoring ───────────────────────────────────────────────────────────────


def score_objective(evidence: dict) -> tuple[float, dict, str | None]:
    """Return (score, criteria, hard exclusion or None).

    Environment and technical points are computed first, because the
    no-evidence exclusion depends on them and not on the output fields.
    """
    if not evidence["name_ok"]:
        return 0.0, {}, "no-name"
    if not evidence["coord_ok"]:
        return 0.0, {}, "no-coordinate"
    if not evidence["country"]:
        return 0.0, {}, "no-country"

    glacier = evidence["glacier_m"]
    environment = 0.0
    if glacier is not None and glacier <= 2000:
        environment += 16
    elif glacier is not None and glacier <= 5000:
        environment += 9
    # An attached alpine route is direct evidence of an alpine climb on this
    # mountain, so it counts for more than an area that merely reports alpine
    # climbs nearby.
    if evidence["routes"]:
        environment += 20
    elif evidence["area_alpine"]:
        environment += 9
    elif evidence.get("alpine_range"):
        # The summit is in a range that is used for alpine mountaineering.
        # This is a recorded classification, not an elevation test.
        environment += 12
    environment = min(25.0, environment)

    technical = 0.0
    if evidence["graded_routes"]:
        technical += 22
    elif evidence["routes"]:
        technical += 14
    elif evidence["area_alpine"]:
        technical += 14
    if evidence["area_ice_mixed"]:
        technical += 4
    on_alpine_ground = evidence.get("alpine_range") or (glacier is not None and glacier <= 5000)
    if not technical and evidence["first_ascent"] and on_alpine_ground:
        technical = 14
    elif not technical and evidence["first_ascent"]:
        technical = 6
    technical = min(30.0, technical)

    if environment == 0 and technical == 0 and not evidence["first_ascent"]:
        return 0.0, {}, "no-evidence"

    documented = 0.0
    if evidence["first_ascent"]:
        documented += 10
    if evidence["wikipedia"]:
        documented += 6
    if (evidence["prominence_m"] or 0) >= 300:
        documented += 2
    if (evidence["elevation_m"] or 0) >= 3000:
        documented += 2
    documented = min(20.0, documented)

    credibility = 8.0
    if evidence["wikipedia"]:
        credibility += 4
    if evidence["area_alpine"] or evidence["routes"]:
        credibility += 3
    credibility = min(15.0, credibility)

    independent = 0.0
    prominence = evidence["prominence_m"] or 0
    if prominence >= 1000:
        independent = 10
    elif prominence >= 300:
        independent = 7
    elif prominence >= 100:
        independent = 4
    elif (evidence["isolation_km"] or 0) >= 1:
        independent = 2
    independent = min(10.0, independent)

    criteria = {
        "environment": round(environment, 1),
        "technical": round(technical, 1),
        "documented": round(documented, 1),
        "credibility": round(credibility, 1),
        "independent": round(independent, 1),
    }
    return round(sum(criteria.values()), 1), criteria, None


def tier_of(evidence: dict, score: float) -> str:
    if (evidence["routes"] or 0) >= 3:
        return "1"
    if (evidence["area_alpine"] or 0) >= 500:
        return "1"
    if (evidence["elevation_m"] or 0) >= 5000 and (evidence["prominence_m"] or 0) >= 1000:
        return "1"
    if score >= 80:
        return "2"
    return "3"


def verification_of(evidence: dict, score: float) -> tuple[str, list[str]]:
    reasons: list[str] = []
    basics = evidence["name_ok"] and evidence["coord_ok"] and evidence["country"]
    if not basics:
        return "unconfirmed", ["missing name, coordinate or country"]
    if not evidence["env"] or not evidence["tech"]:
        return "unconfirmed", ["no environment or technical evidence"]
    lineages = 1 + (1 if (evidence["area_alpine"] or evidence["routes"]) else 0)
    strong = (
        evidence["wikipedia"]
        and evidence["first_ascent"]
        and (
            evidence.get("alpine_range")
            or (evidence["glacier_m"] is not None and evidence["glacier_m"] <= 5000)
        )
    )
    if lineages >= 2:
        return "verified", ["two independent lineages (Wikidata and OpenBeta)"]
    if strong:
        return "verified", ["article, documented first ascent and glaciated terrain"]
    if (
        evidence["wikipedia"]
        or evidence["first_ascent"]
        or evidence["prominence_m"]
        or evidence["range"]
    ):
        return "corroborated", ["one lineage with a corroborating detail"]
    return "unconfirmed", ["one lineage and no corroborating detail"]


# ── build ─────────────────────────────────────────────────────────────────


def _insert_source_record(connection, source_id, uid, name, kind, lat, lon, raw, url="") -> None:
    connection.execute(
        """
        INSERT OR REPLACE INTO source_records
        (record_key, source_id, source_uid, name, name_norm, kind, lat, lon,
         country, region, path_json, tags_json, description, source_url,
         raw_json, fetched_at, source_version, geometry_json, geometry_kind, created_at)
        VALUES (?,?,?,?,?,?,?,?,'','','[]','{}','',?,?,?,?,?,?,?)
        """,
        (
            f"{source_id}:{uid}",
            source_id,
            uid,
            name,
            name_key(name),
            kind,
            lat,
            lon,
            url,
            json.dumps(raw, ensure_ascii=False, separators=(",", ":")),
            now(),
            "sparql" if source_id == "wikidata" else "parquet/areas",
            json.dumps({"type": "Point", "coordinates": [lon, lat]}) if coord_ok(lat, lon) else None,
            "point" if coord_ok(lat, lon) else None,
            now(),
        ),
    )


def build() -> dict:
    ensure_dirs(OUT_DIR, REPORTS)
    started = time.time()
    work_path = DB_PATH + ".building"
    if os.path.exists(work_path):
        os.remove(work_path)
    connection = _connect(work_path)
    _reset(connection)
    _register_sources(connection)

    focus = read_json(os.path.join(ROOT, ".cache", "alpine", "raw", "focus.json"), {}) or {}
    limit = int(focus.get("limit") or 0)

    base = wikidata.load("base", 9)
    if limit:
        base = base[:limit]
    country_map = {row[0]: row[1] for row in wikidata.load("country", 2) if row[1]}
    range_map = {row[0]: row[1] for row in wikidata.load("range", 2) if row[1]}
    sitelink_map = {row[0]: row[1] for row in wikidata.load("sitelink", 2) if row[1]}
    first_map: dict[str, tuple[str, str]] = {}
    for row in wikidata.load("first", 3):
        if row[0] and row[0] not in first_map:
            first_map[row[0]] = (row[1] or "", row[2] or "")
    glacier_grid, glacier_rows = _glacier_grid()
    alpine_ranges = _alpine_range_names()
    places = _terrane_places()
    areas = openbeta.load_areas()
    area_by_name, area_grid = _area_index(areas)

    print(
        f"alpine build: {len(base):,} candidate rows, {glacier_rows:,} glaciers, "
        f"{len(areas):,} alpine areas, {len(places):,} existing summit rows",
        flush=True,
    )

    batch = []
    candidates = 0
    excluded = 0
    reasons: dict[str, int] = {}
    seen_qids: set[str] = set()
    for qid, name, lon, lat, ele, prom, iso, ele_raw, prom_raw in base:
        # A mountain can carry more than one English label. It is one mountain.
        if qid in seen_qids:
            continue
        seen_qids.add(qid)
        candidates += 1
        place = places.get(qid)
        # Antarctica is a treaty area, not a country, so Wikidata gives these
        # summits no P17. The latitude is the honest label, not a guess.
        country = country_map.get(qid) or ""
        country_source = "wikidata" if country else ""
        if not country and lat is not None and lat <= -60:
            country, country_source = "Antarctica", "latitude"
        area = _area_evidence(area_by_name, area_grid, name, lat, lon)
        first = first_map.get(qid)
        glacier_m = _nearest_glacier_m(glacier_grid, lat, lon)
        evidence = {
            "name_ok": bool(name) and len(str(name).strip()) >= 2,
            "coord_ok": coord_ok(lat, lon),
            "country": country,
            "country_source": country_source,
            "range": range_map.get(qid) or "",
            "alpine_range": _in_alpine_range(range_map.get(qid) or "", alpine_ranges),
            "wikipedia": sitelink_map.get(qid) or "",
            "first_ascent": bool(first and (first[0] or first[1])),
            "first_date": (first or ("", ""))[0],
            "first_person": (first or ("", ""))[1],
            "elevation_m": ele,
            "prominence_m": prom,
            "isolation_km": iso,
            "elevation_source": ele_raw or "",
            "prominence_source": prom_raw or "",
            "glacier_m": round(glacier_m) if glacier_m is not None else None,
            "area_alpine": int((area or {}).get("alpine") or 0),
            "area_ice_mixed": int((area or {}).get("ice") or 0)
            + int((area or {}).get("mixed") or 0),
            "area_name": (area or {}).get("name") or "",
            "routes": 0,
            "graded_routes": 0,
            "place": (place or {}).get("slug") or "",
            "place_band": (place or {}).get("band") or "",
            "env": 0,
            "tech": 0,
        }
        score, criteria, exclusion = score_objective(evidence)
        evidence["env"] = criteria.get("environment", 0)
        evidence["tech"] = criteria.get("technical", 0)
        state, _ = verification_of(evidence, score)
        slug = (place or {}).get("slug") or slugify(name)
        tier = None if exclusion else tier_of(evidence, score)
        publication = "rejected" if exclusion else "unconfirmed"
        if exclusion:
            excluded += 1
            reasons[exclusion] = reasons.get(exclusion, 0) + 1
        batch.append(
            (
                stable_id("objective", qid),
                slug,
                "wikidata",
                qid,
                qid,
                str(name).strip(),
                name_key(name),
                lat,
                lon,
                ele,
                prom,
                iso,
                evidence["country"],
                "",
                evidence["range"],
                "",
                evidence["place"],
                evidence["first_date"],
                evidence["first_person"],
                evidence["wikipedia"],
                score,
                tier,
                "rejected" if exclusion else state,
                publication,
                exclusion,
                json.dumps(evidence, ensure_ascii=False, separators=(",", ":")),
                now(),
                now(),
            )
        )
        _insert_source_record(
            connection,
            "wikidata",
            qid,
            str(name).strip(),
            "mountain",
            lat,
            lon,
            {"qid": qid, "elevation": ele, "prominence": prom, "range": evidence["range"]},
            evidence["wikipedia"],
        )
        if len(batch) >= 5000:
            _flush(connection, batch)
            batch = []
    _flush(connection, batch)

    connection.execute(
        """
        INSERT INTO qualification_assessments
        (objective_id, assessed_at, score, tier, criteria_json, evidence_json, state, reasons_json)
        SELECT id, ?, score, tier, '{}', evidence_json, verification, '[]'
        FROM alpine_objectives
        """,
        (now(),),
    )
    connection.commit()

    renamed = _unique_slugs(connection)
    routes_summary = _attach_routes(connection)
    routes_summary["duplicateRoutes"] = _dedupe_routes(connection)
    unit_refined = _refine_units(connection)
    duplicates = _dedupe(connection)
    connection.execute(
        "INSERT OR REPLACE INTO meta VALUES ('candidates', ?)", (str(candidates),)
    )
    connection.execute("INSERT OR REPLACE INTO meta VALUES ('excluded', ?)", (str(excluded),))
    connection.execute(
        "INSERT OR REPLACE INTO meta VALUES ('buildSeconds', ?)",
        (str(round(time.time() - started, 1)),),
    )
    connection.commit()
    connection.close()
    os.replace(work_path, DB_PATH)
    return {
        "candidates": candidates,
        "excluded": excluded,
        "reasons": reasons,
        "routes": routes_summary,
        "duplicates": duplicates,
        "renamedSlugs": renamed,
        "unitRefined": unit_refined,
        "seconds": round(time.time() - started, 1),
    }


def _unique_slugs(connection) -> int:
    """Two different mountains can share a name. One slug can only name one row.

    The best-scored row keeps the plain slug; each later row gets its QID, so a
    rebuild gives the same suffix and a published link stays stable.
    """
    rows = connection.execute(
        "SELECT id, slug, qid, name FROM alpine_objectives ORDER BY score DESC, qid"
    ).fetchall()
    used: set[str] = set()
    changed = []
    for row in rows:
        slug = row["slug"] or slugify(row["name"] or "") or "objective"
        if slug in used:
            base = slug
            suffix = str(row["qid"] or row["id"]).lower()
            slug = f"{base}-{suffix}"
            step = 2
            while slug in used:
                slug = f"{base}-{suffix}-{step}"
                step += 1
            changed.append((slug, row["id"]))
        used.add(slug)
    if changed:
        connection.executemany("UPDATE alpine_objectives SET slug = ? WHERE id = ?", changed)
        connection.commit()
    return len(changed)


def _flush(connection, batch) -> None:
    connection.executemany(
        """
        INSERT OR REPLACE INTO alpine_objectives
        (id, slug, source_id, source_uid, qid, name, name_norm, lat, lon,
         elevation_m, prominence_m, isolation_km, country, region, range,
         parent_name, place_slug, first_ascent_date, first_ascent_person,
         wikipedia, score, tier, verification, publication, excluded_reason,
         evidence_json, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        batch,
    )
    connection.commit()


def _refine_units(connection) -> int:
    """Read the stated unit for objects near the gate, then re-score them.

    The bulk query cannot carry the unit, so a height is trusted here, where the
    source names it. A value with no stated unit keeps the bound rule and says so
    in its evidence.
    """
    rows = connection.execute(
        "SELECT id, qid, elevation_m, prominence_m, evidence_json FROM alpine_objectives "
        "WHERE qid IS NOT NULL AND score >= 50 "
        "AND (elevation_m IS NOT NULL OR prominence_m IS NOT NULL)"
    ).fetchall()
    if not rows:
        return 0
    try:
        units.fetch([row["qid"] for row in rows])
    except Exception as err:  # noqa: BLE001 - an offline rebuild keeps the cache
        print(f"units: fetch skipped ({err})", flush=True)
    table = units.load()
    changed = 0
    for row in rows:
        evidence = json.loads(row["evidence_json"] or "{}")
        elevation, elevation_raw = units.stated(row["qid"], "ele", row["elevation_m"], table)
        prominence, prominence_raw = units.stated(row["qid"], "prom", row["prominence_m"], table)
        unchanged = (
            abs((elevation or 0) - (row["elevation_m"] or 0)) < 0.05
            and abs((prominence or 0) - (row["prominence_m"] or 0)) < 0.05
            and elevation_raw == (evidence.get("elevation_source") or "")
            and prominence_raw == (evidence.get("prominence_source") or "")
        )
        if unchanged:
            continue
        evidence.update(
            {
                "elevation_m": elevation,
                "prominence_m": prominence,
                "elevation_source": elevation_raw,
                "prominence_source": prominence_raw,
            }
        )
        score, criteria, exclusion = score_objective(evidence)
        evidence["env"] = criteria.get("environment", 0)
        evidence["tech"] = criteria.get("technical", 0)
        state, _ = verification_of(evidence, score)
        tier = None if exclusion else tier_of(evidence, score)
        connection.execute(
            """
            UPDATE alpine_objectives SET elevation_m=?, prominence_m=?, score=?, tier=?,
              verification=?, excluded_reason=?, evidence_json=?, updated_at=? WHERE id=?
            """,
            (
                elevation,
                prominence,
                score,
                tier,
                "rejected" if exclusion else state,
                exclusion,
                json.dumps(evidence, ensure_ascii=False, separators=(",", ":")),
                now(),
                row["id"],
            ),
        )
        changed += 1
    connection.commit()
    return changed


def _dedupe_routes(connection) -> int:
    """Drop an exact repeat of a route on the same objective.

    A repeat means the same name, type and grade on the same objective. The source
    sometimes holds one climb twice with a slightly different first-ascent note
    (`L.Muir` and `L. Muir`); that is one route. A different grade or type is a
    different route and both rows stay.
    """
    before = connection.execute("SELECT count(*) FROM alpine_routes").fetchone()[0]
    connection.execute(
        """
        DELETE FROM alpine_routes WHERE id IN (
          SELECT id FROM (
            SELECT id, ROW_NUMBER() OVER (
              PARTITION BY objective_id, name_norm, route_type, IFNULL(grade, '')
              ORDER BY (first_ascent IS NULL), (length_m IS NULL), id
            ) AS place
            FROM alpine_routes WHERE objective_id IS NOT NULL
          ) WHERE place > 1
        )
        """
    )
    connection.commit()
    after = connection.execute("SELECT count(*) FROM alpine_routes").fetchone()[0]
    return before - after


def _attach_routes(connection) -> dict:
    """Attach a route only when the source places it at the objective."""
    routes = openbeta.load_routes()
    attached = 0
    name_matched = 0
    unattached = []
    for route in routes:
        lat, lon = route.get("lat"), route.get("lon")
        objective_id = None
        method = ""
        confidence = 0.0
        distance = None

        for field in ("area", "crag", "region"):
            value = name_key(route.get(field))
            if not value:
                continue
            row = connection.execute(
                "SELECT id, lat, lon FROM alpine_objectives WHERE name_norm = ? LIMIT 1",
                (value,),
            ).fetchone()
            if row and coord_ok(row["lat"], row["lon"]) and coord_ok(lat, lon):
                gap = haversine_m((lon, lat), (row["lon"], row["lat"]))
                if gap <= 50000:
                    objective_id, method, confidence, distance = row["id"], "name", 0.8, gap
                    name_matched += 1
                    break

        if objective_id is None and coord_ok(lat, lon):
            cursor = connection.execute(
                "SELECT id, lat, lon FROM alpine_objectives WHERE lat BETWEEN ? AND ? "
                "AND lon BETWEEN ? AND ?",
                (lat - 0.02, lat + 0.02, lon - 0.02, lon + 0.02),
            )
            best = None
            for row in cursor:
                gap = haversine_m((lon, lat), (row["lon"], row["lat"]))
                if gap <= 1000 and (best is None or gap < best[0]):
                    best = (gap, row)
            if best is not None:
                distance, row = best
                objective_id, method, confidence = row["id"], "coordinate", 0.7

        styles = ["alpine"]
        if route.get("trad") or route.get("sport"):
            styles.append("rock")
        route_id = stable_id("route", "openbeta", route["uid"])
        verification = "unconfirmed"
        if objective_id:
            verification = (
                "verified" if (route.get("grade") or route.get("firstAscent")) else "corroborated"
            )
            attached += 1
        else:
            unattached.append(
                {
                    "id": route_id,
                    "name": route["name"],
                    "country": route.get("country"),
                    "region": route.get("region"),
                    "area": route.get("area"),
                    "grade": route.get("grade"),
                    "lat": lat,
                    "lon": lon,
                }
            )
        connection.execute(
            """
            INSERT OR REPLACE INTO alpine_routes
            (id, source_id, source_uid, objective_id, name, name_norm, lat, lon,
             route_type, grade, grade_system, rock_grade, ice_grade, mixed_grade,
             length_m, elevation_gain_m, styles_json, first_ascent, description,
             source_url, geometry_json, verification, publication, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                route_id,
                "openbeta",
                route["uid"],
                objective_id,
                route["name"],
                name_key(route["name"]),
                lat,
                lon,
                "alpine",
                route.get("grade") or None,
                "YDS" if route.get("grade") else None,
                route.get("grade") or None,
                None,
                None,
                route.get("length"),
                None,
                json.dumps(styles, ensure_ascii=False),
                route.get("firstAscent") or None,
                None,
                f"https://openbeta.io/climb/{route['uid']}",
                json.dumps({"type": "Point", "coordinates": [lon, lat]})
                if coord_ok(lat, lon)
                else None,
                verification,
                "unconfirmed",
                now(),
                now(),
            ),
        )
        _insert_source_record(
            connection, "openbeta", route["uid"], route["name"], "route", lat, lon, route
        )
        if objective_id:
            connection.execute(
                """
                INSERT INTO verification_events
                (subject_id, subject_kind, checked_at, state, score, checks_json, reasons_json)
                VALUES (?,?,?,?,?,?,?)
                """,
                (
                    route_id,
                    "route",
                    now(),
                    verification,
                    0.8 if method == "name" else 0.7,
                    json.dumps({"method": method, "distanceM": round(distance or 0, 1)}),
                    "[]",
                ),
            )
            connection.execute(
                """
                INSERT OR IGNORE INTO entity_sources
                (objective_id, source_id, source_uid, match_method, match_confidence, distance_m, first_seen)
                VALUES (?,?,?,?,?,?,?)
                """,
                (
                    objective_id,
                    "openbeta",
                    route["uid"],
                    f"route-{method}",
                    confidence,
                    round(distance or 0, 1),
                    now(),
                ),
            )
    connection.commit()

    touched = [
        row[0]
        for row in connection.execute(
            "SELECT DISTINCT objective_id FROM alpine_routes WHERE objective_id IS NOT NULL"
        )
    ]
    for objective_id in touched:
        _rescore(connection, objective_id)
    connection.commit()
    write_json(
        os.path.join(REPORTS, "routes-unattached.json"),
        {
            "generated": now()[:10],
            "count": len(unattached),
            "note": "OpenBeta alpine routes with no matching objective. Not attached, not published.",
            "items": unattached[:2000],
        },
    )
    return {
        "routes": len(routes),
        "attached": attached,
        "nameMatched": name_matched,
        "unattached": len(unattached),
        "objectivesWithRoutes": len(touched),
    }


def _rescore(connection, objective_id: str) -> None:
    row = connection.execute(
        "SELECT evidence_json, excluded_reason FROM alpine_objectives WHERE id = ?",
        (objective_id,),
    ).fetchone()
    if not row or row["excluded_reason"] == "duplicate":
        return
    evidence = json.loads(row["evidence_json"] or "{}")
    counts = connection.execute(
        "SELECT count(*) c, sum(CASE WHEN grade IS NOT NULL THEN 1 ELSE 0 END) g "
        "FROM alpine_routes WHERE objective_id = ?",
        (objective_id,),
    ).fetchone()
    evidence["routes"] = int(counts["c"] or 0)
    evidence["graded_routes"] = int(counts["g"] or 0)
    score, criteria, exclusion = score_objective(evidence)
    evidence["env"] = criteria.get("environment", 0)
    evidence["tech"] = criteria.get("technical", 0)
    if exclusion:
        connection.execute(
            "UPDATE alpine_objectives SET score = ?, excluded_reason = ?, verification = 'rejected', "
            "publication = 'rejected', evidence_json = ?, updated_at = ? WHERE id = ?",
            (score, exclusion, json.dumps(evidence, ensure_ascii=False), now(), objective_id),
        )
        return
    state, _ = verification_of(evidence, score)
    connection.execute(
        "UPDATE alpine_objectives SET score = ?, tier = ?, verification = ?, evidence_json = ?, "
        "updated_at = ? WHERE id = ?",
        (
            score,
            tier_of(evidence, score),
            state,
            json.dumps(evidence, ensure_ascii=False),
            now(),
            objective_id,
        ),
    )


def _dedupe(connection) -> dict:
    """Two records of the same summit within 150 m are one objective."""
    duplicates = 0
    reviewed = 0
    cursor = connection.execute(
        "SELECT name_norm FROM alpine_objectives WHERE name_norm <> '' "
        "GROUP BY name_norm HAVING count(*) > 1"
    )
    names = [row[0] for row in cursor.fetchall()]
    for name_norm in names:
        rows = connection.execute(
            "SELECT id, name, lat, lon, score, excluded_reason FROM alpine_objectives "
            "WHERE name_norm = ? ORDER BY score DESC",
            (name_norm,),
        ).fetchall()
        for index, first in enumerate(rows):
            if first["excluded_reason"] == "duplicate":
                continue
            for second in rows[index + 1 :]:
                if second["excluded_reason"] == "duplicate":
                    continue
                if not (
                    coord_ok(first["lat"], first["lon"]) and coord_ok(second["lat"], second["lon"])
                ):
                    continue
                distance = haversine_m(
                    (first["lon"], first["lat"]), (second["lon"], second["lat"])
                )
                if distance > 150:
                    if distance < 5000:
                        reviewed += 1
                        connection.execute(
                            "INSERT OR REPLACE INTO match_candidates VALUES (?,?,?,?,?,?,?)",
                            (
                                first["id"],
                                second["id"],
                                round(1 - distance / 5000, 4),
                                "name+proximity",
                                "review",
                                json.dumps({"distanceM": round(distance, 1)}),
                                now(),
                            ),
                        )
                    continue
                duplicates += 1
                connection.execute(
                    "UPDATE alpine_objectives SET excluded_reason = 'duplicate', "
                    "verification = 'rejected', publication = 'rejected', evidence_json = ?, "
                    "updated_at = ? WHERE id = ?",
                    (
                        json.dumps(
                            {"duplicate_of": first["id"], "distance_m": round(distance, 1)},
                            ensure_ascii=False,
                        ),
                        now(),
                        second["id"],
                    ),
                )
                connection.execute(
                    "INSERT OR REPLACE INTO match_candidates VALUES (?,?,?,?,?,?,?)",
                    (
                        first["id"],
                        second["id"],
                        round(1 - distance / 150, 4),
                        "same-name+150m",
                        "duplicate",
                        json.dumps({"distanceM": round(distance, 1)}),
                        now(),
                    ),
                )
                break
    connection.commit()
    return {"duplicateGroups": len(names), "duplicates": duplicates, "reviewPairs": reviewed}

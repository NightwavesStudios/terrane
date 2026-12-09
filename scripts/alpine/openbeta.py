#!/usr/bin/env python3
"""OpenBeta: the cached area pages and the route Parquet file (CC0 1.0).

No network call. The climbing pipeline already cached the area tree and
downloaded the route export; this stage reads those files read-only and writes
only its own compact extracts.

Two different things come out:

* **routes** — individual climbs with `is_alpine` set, with their own name,
  grade, length, first-ascent text and coordinate. These are the only
  route-level alpine records a permitted source gives us at volume.
* **areas** — an area that reports alpine, ice or mixed climbs. That is a claim
  about the area, not a route record, and it is used as evidence only.

The area aggregate has no pitch distribution and no per-route link, so an area
is never turned into a route here.
"""

from __future__ import annotations

import json
import os

from .common import OPENBETA_RAW, now, today, write_json, write_jsonl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CLIMBING_RAW = os.path.join(ROOT, ".cache", "climbing", "raw", "openbeta")
AREAS_NDJSON = os.path.join(CLIMBING_RAW, "areas.ndjson")
PARQUET = os.path.join(CLIMBING_RAW, "parquet", "openbeta-climbs.parquet")


def extract_areas() -> dict:
    """Areas that state an alpine, ice or mixed climb count."""
    os.makedirs(OPENBETA_RAW, exist_ok=True)
    rows = []
    seen = set()
    scanned = 0
    with open(AREAS_NDJSON, encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            scanned += 1
            try:
                record = json.loads(line)
            except ValueError:
                continue
            aggregate = (record.get("aggregate") or {}).get("byDiscipline") or {}
            alpine = int(((aggregate.get("alpine") or {}).get("total")) or 0)
            ice = int(((aggregate.get("ice") or {}).get("total")) or 0)
            mixed = int(((aggregate.get("mixed") or {}).get("total")) or 0)
            if alpine <= 0 and ice <= 0 and mixed <= 0:
                continue
            metadata = record.get("metadata") or {}
            uid = str(record.get("uuid") or "")
            if not uid or uid in seen:
                continue
            seen.add(uid)
            rows.append(
                {
                    "source": "openbeta",
                    "uid": uid,
                    "name": str(record.get("area_name") or "").strip(),
                    "path": [str(token) for token in (record.get("pathTokens") or []) if token],
                    "lat": metadata.get("lat"),
                    "lon": metadata.get("lng"),
                    "alpine": alpine,
                    "ice": ice,
                    "mixed": mixed,
                    "totalClimbs": int(record.get("totalClimbs") or 0),
                    "mpId": str(metadata.get("mp_id") or ""),
                    "leaf": bool(metadata.get("leaf")),
                }
            )
    count = write_jsonl(os.path.join(OPENBETA_RAW, "alpine-areas.ndjson"), rows)
    return {
        "scanned": scanned,
        "areas": count,
        "withAlpine": sum(1 for row in rows if row["alpine"] > 0),
        "withIceOrMixed": sum(1 for row in rows if row["ice"] > 0 or row["mixed"] > 0),
    }


def extract_routes() -> dict:
    """Every `is_alpine` route in the cached Parquet export."""
    os.makedirs(OPENBETA_RAW, exist_ok=True)
    if not os.path.exists(PARQUET):
        write_json(
            os.path.join(OPENBETA_RAW, "routes.meta.json"),
            {"status": "missing", "path": PARQUET, "generated": now()},
        )
        return {"status": "missing", "routes": 0}

    import duckdb

    connection = duckdb.connect()
    cursor = connection.execute(
        """
        SELECT climb_id, climb_name, grade_yds, is_sport, is_trad, is_boulder,
               is_top_rope, length_meters, first_ascent, country, state_province,
               region, area, crag, latitude, longitude
        FROM read_parquet(?)
        WHERE is_alpine
        ORDER BY climb_id
        """,
        [PARQUET],
    )
    columns = [item[0] for item in cursor.description]
    rows = []
    for record in cursor.fetchall():
        row = dict(zip(columns, record))
        if not row.get("climb_id") or not str(row.get("climb_name") or "").strip():
            continue
        rows.append(
            {
                "source": "openbeta",
                "uid": str(row["climb_id"]),
                "name": str(row["climb_name"]).strip(),
                "grade": str(row.get("grade_yds") or "").strip(),
                "sport": bool(row.get("is_sport")),
                "trad": bool(row.get("is_trad")),
                "boulder": bool(row.get("is_boulder")),
                "topRope": bool(row.get("is_top_rope")),
                "length": row.get("length_meters"),
                "firstAscent": str(row.get("first_ascent") or "").strip(),
                "country": str(row.get("country") or "").strip(),
                "region": str(row.get("state_province") or "").strip(),
                "area": str(row.get("area") or "").strip(),
                "crag": str(row.get("crag") or "").strip(),
                "lat": row.get("latitude"),
                "lon": row.get("longitude"),
            }
        )
    count = write_jsonl(os.path.join(OPENBETA_RAW, "alpine-routes.ndjson"), rows)
    meta = {
        "status": "ok",
        "generated": now(),
        "parquet": os.path.basename(PARQUET),
        "routes": count,
        "graded": sum(1 for row in rows if row["grade"]),
        "withFirstAscent": sum(1 for row in rows if row["firstAscent"]),
        "withCoordinate": sum(1 for row in rows if row["lat"] is not None),
        "countries": _count(rows, "country"),
        "licence": "CC0 1.0",
        "note": "route-level alpine climbs only; area summaries stay evidence",
    }
    write_json(os.path.join(OPENBETA_RAW, "routes.meta.json"), meta)
    return meta


def _count(rows, key) -> dict:
    counts: dict[str, int] = {}
    for row in rows:
        value = str(row.get(key) or "").strip() or "unknown"
        counts[value] = counts.get(value, 0) + 1
    return dict(sorted(counts.items(), key=lambda item: -item[1]))


def _read_ndjson(path: str) -> list[dict]:
    rows = []
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def load_routes() -> list[dict]:
    return _read_ndjson(os.path.join(OPENBETA_RAW, "alpine-routes.ndjson"))


def load_areas() -> list[dict]:
    return _read_ndjson(os.path.join(OPENBETA_RAW, "alpine-areas.ndjson"))


def run() -> dict:
    areas = extract_areas()
    routes = extract_routes()
    payload = {"generated": today(), "areas": areas, "routes": routes}
    write_json(os.path.join(OPENBETA_RAW, "summary.json"), payload)
    return payload

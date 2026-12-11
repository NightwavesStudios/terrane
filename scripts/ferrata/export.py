#!/usr/bin/env python3
"""The committed export, built only from published rows.

`src/data/ferrata/catalog.json` is the small index. One shard per first slug
character holds the full rows. `meta.json` holds the counts and the named gaps,
never prose that can go stale. `reports/ferrata/coverage.md` adds the
country-by-country table the brief asks for.
"""

from __future__ import annotations

import json
import os
import sqlite3
from collections import Counter, defaultdict

from .common import (
    OSM_RAW,
    OUT_DIR,
    REPORTS,
    coord_ok,
    ensure_dirs,
    now,
    read_json,
    simplify_line,
    write_json,
)
from .verify import PUBLISHED, STATE_ORDER

MAX_POINTS = 300
TOLERANCE_M = 10.0


def _ledger_summary() -> dict:
    """The harvest ledger, so the coverage report states what is not done."""
    payload = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}
    return {
        "planned": payload.get("planned", 0),
        "selected": payload.get("selected", 0),
        "parsed": payload.get("parsed", 0),
        "failed": payload.get("failed", 0),
        "skipped": payload.get("skipped", 0),
        "pending": payload.get("pending", 0),
        "pendingWorld": payload.get("pendingWorld", 0),
        "skippedLeaves": payload.get("skippedLeaves") or [],
        "failedLeaves": payload.get("failedLeaves") or [],
    }


def _connect(path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    return connection


def _load(connection: sqlite3.Connection) -> tuple:
    routes = [dict(row) for row in connection.execute("SELECT * FROM canonical_routes")]
    sources = defaultdict(list)
    for row in connection.execute("SELECT * FROM entity_sources"):
        sources[row["route_id"]].append(dict(row))
    links = defaultdict(list)
    for row in connection.execute("SELECT * FROM external_links"):
        links[row["route_id"]].append(dict(row))
    features = defaultdict(list)
    for row in connection.execute("SELECT * FROM route_features"):
        features[row["route_id"]].append(row["feature"])
    names = defaultdict(list)
    for row in connection.execute("SELECT * FROM route_names"):
        names[row["route_id"]].append(dict(row))
    coverage = [dict(row) for row in connection.execute("SELECT * FROM country_coverage")]
    return routes, sources, links, features, names, coverage


def _simplified(geometry):
    kind = (geometry or {}).get("type")
    coords = (geometry or {}).get("coordinates")
    if kind == "LineString" and coords:
        line = simplify_line(coords, tolerance_m=TOLERANCE_M, max_points=MAX_POINTS)
        return {"type": "LineString", "coordinates": line} if len(line) >= 2 else None
    if kind == "MultiLineString" and coords:
        parts = [
            simplify_line(part, tolerance_m=TOLERANCE_M, max_points=MAX_POINTS)
            for part in coords
        ]
        parts = [part for part in parts if len(part) >= 2]
        if len(parts) == 1:
            return {"type": "LineString", "coordinates": parts[0]}
        return {"type": "MultiLineString", "coordinates": parts} if parts else None
    if kind == "Point" and coords:
        return {"type": "Point", "coordinates": coords}
    return None


def _row(route, sources, links, features, names) -> dict:
    row = {
        "id": route["id"],
        "slug": route["slug"],
        "name": route["name"],
        "country": route["country"] or "",
        "region": route["region"] or "",
        "lat": round(route["lat"], 6),
        "lon": round(route["lon"], 6),
        "verification": route["publication"],
        "evidence": json.loads(route["evidence_json"] or "[]"),
        "sources": sorted({item["source_id"] for item in sources}),
    }
    alt = sorted(
        {
            item["name"]
            for item in names
            if item["name"] and item["name"] != route["name"]
        }
    )
    if alt:
        row["altNames"] = alt
    if route["group_name"]:
        row["group"] = route["group_name"]
    if route["grade_raw"]:
        row["grade"] = {
            "raw": route["grade_raw"],
            "system": route["grade_system"] or "via_ferrata_scale",
        }
    for key, column in (
        ("lengthM", "length_m"),
        ("equippedLengthM", "equipped_length_m"),
        ("elevationGainM", "elevation_gain_m"),
        ("highPointM", "high_point_m"),
        ("durationMin", "duration_min"),
        ("approachMin", "approach_min"),
    ):
        value = route[column]
        if value is not None:
            row[key] = value
    for key, column in (
        ("descent", "descent_text"),
        ("season", "season"),
        ("access", "access"),
        ("status", "status"),
        ("construction", "construction"),
        ("operator", "operator"),
        ("fee", "fee"),
        ("description", "description"),
    ):
        if route[column]:
            row[key] = route[column]
    if features:
        row["features"] = sorted(set(features))
    if route["primary_source"] == "osm_ferrata" and route["primary_uid"]:
        kind, _, number = route["primary_uid"].partition("/")
        if kind in {"node", "way", "relation"} and number.isdigit():
            row["osm"] = {"type": kind, "id": int(number)}
            for column, key in (
                ("osm_version", "version"),
                ("osm_timestamp", "timestamp"),
            ):
                if route.get(column):
                    row["osm"][key] = route[column]
    if links:
        row["links"] = [
            {"provider": item["provider"], "url": item["url"]}
            for item in links
            if item["url"]
        ]
    geometry = _simplified(json.loads(route["geometry_json"])) if route["geometry_json"] else None
    if geometry:
        row["geometry"] = geometry
    return row


def export(connection: sqlite3.Connection, verification: dict) -> dict:
    ensure_dirs(OUT_DIR, REPORTS)
    routes, sources, links, features, names, coverage = _load(connection)
    by_id = {route["id"]: route for route in routes}
    published_ids = {
        route["id"] for route in routes if route["publication"] in PUBLISHED
    }

    rows = []
    for route in routes:
        if route["id"] not in published_ids:
            continue
        rows.append(
            _row(
                route,
                sources.get(route["id"], []),
                links.get(route["id"], []),
                features.get(route["id"], []),
                names.get(route["id"], []),
            )
        )
    rows.sort(key=lambda item: (item["name"].lower(), item["id"]))

    shard_dir = os.path.join(OUT_DIR, "routes")
    os.makedirs(shard_dir, exist_ok=True)
    for name in os.listdir(shard_dir):
        if name.endswith(".json"):
            os.remove(os.path.join(shard_dir, name))

    grouped = defaultdict(dict)
    for row in rows:
        key = row["slug"][:1].lower()
        key = key if key.isalnum() else "_"
        grouped[key][row["slug"]] = row

    shards = {}
    total_bytes = 0
    for key, items in sorted(grouped.items()):
        path = os.path.join(shard_dir, f"{key}.json")
        write_json(path, {"generated": now()[:10], "items": items})
        shards[key] = f"routes/{key}.json"
        total_bytes += os.path.getsize(path)

    index_path = os.path.join(OUT_DIR, "catalog.json")
    write_json(
        index_path,
        {
            "generated": now()[:10],
            "count": len(rows),
            "note": "Sharded by first slug character. Full rows live in the named shard.",
            "shards": shards,
        },
    )
    total_bytes += os.path.getsize(index_path)

    link_rows = [
        {
            "route": row["id"],
            "provider": item["provider"],
            "url": item["url"],
        }
        for route in routes
        if route["id"] in published_ids
        for item in links.get(route["id"], [])
        if item["url"]
    ]
    write_json(
        os.path.join(OUT_DIR, "links.json"),
        {"generated": now()[:10], "count": len(link_rows), "links": link_rows},
    )

    countries = [row for row in coverage if row["published"] > 0]
    countries.sort(key=lambda row: (-row["published"], row["country"]))
    state_counts = Counter(route["publication"] for route in routes)
    with_geometry = sum(1 for row in rows if row.get("geometry"))
    named = sum(1 for route in routes if (route["name"] or "").strip())
    overseas = [route for route in rows if not coord_ok(route["lat"], route["lon"])]

    meta = {
        "generated": now()[:10],
        "scope": "individual via ferrata routes: named protected climbing routes with fixed safety equipment",
        "discovered": len(routes),
        "published": len(rows),
        "verification": {state: state_counts.get(state, 0) for state in STATE_ORDER},
        "countries": len({route["country"] for route in routes if route["country"]}),
        "countryCoverage": [
            {
                "country": row["country"],
                "discovered": row["discovered"],
                "published": row["published"],
                "verified": row["verified"],
                "corroborated": row["corroborated"],
                "sources": json.loads(row["sources_json"] or "[]"),
            }
            for row in countries
        ],
        "sourceRows": dict(
            Counter(item["source_id"] for route in routes for item in sources.get(route["id"], []))
        ),
        "quality": {
            "unnamed": len(routes) - named,
            "noCoordinate": len(overseas),
            "withGeometry": with_geometry,
            "externalLinks": len(link_rows),
            "catalogBytes": total_bytes,
        },
        "reasons": verification.get("reasons", {}),
        "sources": [
            dict(row)
            for row in connection.execute(
                "SELECT id, name, licence, licence_url, attribution, terms, endpoint, cadence, version, fetched_at FROM data_sources ORDER BY id"
            )
        ],
        "gaps": [
            "OSM ferrata mapping is section-based: 5,173 highway=via_ferrata elements but only 327 route=via_ferrata relations, so the grouping rule decides the route count.",
            "An unnamed mapped section is not published: the canonical name must come from a source.",
            "No specialist directory is bulk-reusable. klettersteig.de, Via Peaks, Pick a Peak, Ferrata GO and bergsteigen are link targets, not sources.",
            "The SAT Trentino list is a committed manual extract of the official ODbL register; without it Trentino contributes only its OSM rows.",
            "Existence is not access: no row makes a claim about permission, closure or conditions.",
            "Grades keep the source system. Numeric and letter values are not converted because no source states an equivalence.",
        ],
    }
    write_json(os.path.join(OUT_DIR, "meta.json"), meta)
    decisions = [
        dict(row) for row in connection.execute("SELECT * FROM match_candidates")
    ]
    write_json(
        os.path.join(REPORTS, "match-candidates.json"),
        {
            "generated": meta["generated"],
            "counts": dict(Counter(row["decision"] for row in decisions)),
            "candidates": decisions,
        },
    )
    write_json(
        os.path.join(REPORTS, "coverage.json"),
        {
            "generated": meta["generated"],
            "discovered": meta["discovered"],
            "published": meta["published"],
            "verification": meta["verification"],
            "countries": meta["countryCoverage"],
            "quality": meta["quality"],
            "ledger": _ledger_summary(),
            "gaps": meta["gaps"],
        },
    )
    return meta


def coverage_markdown(meta: dict, build_summary: dict, osm_summary: dict) -> str:
    lines = [
        "# Via ferrata coverage",
        "",
        f"Generated {meta['generated']} by `python3 scripts/ferrata/run.py build`.",
        "",
        "One row is one route. A published row states that an established via ferrata exists and",
        "where it is; it states nothing about access, closures or conditions.",
        "",
        "## Sources",
        "",
        "| Source | Licence | Rows | Note |",
        "| --- | --- | ---: | --- |",
        f"| OpenStreetMap via Geofabrik | ODbL 1.0 | {osm_summary.get('rows', 0):,} rows from {osm_summary.get('parsed', 0)} extracts | `highway=via_ferrata`, `route=via_ferrata`, `via_ferrata_scale` |",
        f"| SAT Trentino | ODbL 1.0 | {build_summary.get('otherRows', 0):,} | committed extract of the official vie ferrate list |",
        "",
        "## Result",
        "",
        f"- Discovered canonical routes: **{meta['discovered']:,}**",
        f"- Published (verified + corroborated): **{meta['published']:,}**",
        f"- Verified: {meta['verification'].get('verified', 0):,}",
        f"- Corroborated: {meta['verification'].get('corroborated', 0):,}",
        f"- Unconfirmed (kept, not published): {meta['verification'].get('unconfirmed', 0):,}",
        f"- Countries with a published route: {len(meta['countryCoverage']):,}",
        f"- Rows with geometry: {meta['quality']['withGeometry']:,}",
        f"- Unnamed rows: {meta['quality']['unnamed']:,}",
        "",
        "## Build",
        "",
        f"- Route relations: {build_summary.get('openstreetmap', {}).get('relations', 0):,}",
        f"- Absorbed member ways: {build_summary.get('openstreetmap', {}).get('absorbedWays', 0):,}",
        f"- Free ways grouped into routes: {build_summary.get('openstreetmap', {}).get('groups', 0):,}",
        f"- Sections merged onto one named route: {build_summary.get('openstreetmap', {}).get('mergedSamePlace', 0):,}",
        f"- Second-source rows merged: {build_summary.get('mergedOther', 0):,}",
        f"- Duplicate rows folded into a parent: {meta.get('duplicateFolds', {}).get('rowsFolded', 0):,}",
        f"- Match decisions written: {build_summary.get('matchDecisions', 0):,}",
        "",
        "## Country coverage",
        "",
        "| Country | Discovered | Published | Verified | Corroborated | Sources |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]
    for row in meta["countryCoverage"]:
        lines.append(
            f"| {row['country']} | {row['discovered']:,} | {row['published']:,} | "
            f"{row['verified']:,} | {row['corroborated']:,} | {', '.join(row['sources'])} |"
        )
    lines += [
        "",
        "## Harvest ledger",
        "",
        f"- Leaves in the world plan: {osm_summary.get('planned', 0):,}",
        f"- Leaves selected for this harvest (`only.txt`): {osm_summary.get('selected', 0):,}",
        f"- Parsed: {osm_summary.get('parsed', 0):,}",
        f"- Failed: {osm_summary.get('failed', 0):,}",
        f"- Skipped by the disk guard: {osm_summary.get('skipped', 0):,}",
        f"- Pending inside the selection: {osm_summary.get('pending', 0):,}",
        f"- Pending in the world plan: {osm_summary.get('pendingWorld', 0):,}",
    ]
    for label, key in (("Skipped", "skippedLeaves"), ("Failed", "failedLeaves")):
        entries = osm_summary.get(key) or []
        if not entries:
            continue
        lines += ["", f"{label} leaves and the reason recorded in the ledger:", ""]
        lines += [f"- `{item.get('cover')}`: {item.get('reason')}" for item in entries]
    pending = osm_summary.get("pendingLeaves") or []
    if pending:
        lines += [
            "",
            f"{len(pending):,} selected leaves are still pending. They are listed in",
            "`.cache/ferrata/raw/osm/state.json` and are harvested by the next run.",
        ]
    else:
        lines += [
            "",
            "Every selected leaf is parsed, skipped or failed. A leaf outside the",
            "selection is in the world plan and is not read by this run.",
        ]
    lines += ["", "## Gaps", ""]
    lines += [f"- {gap}" for gap in meta["gaps"]]
    lines += [
        "",
        "## What is not here",
        "",
        "- Directory routes that no permitted source confirms. The directory is used to find",
        "  a route, never to publish a name, a grade or a description from it.",
        "- Anything without a coordinate, a country or a name.",
        "",
    ]
    return "\n".join(lines)

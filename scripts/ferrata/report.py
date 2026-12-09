#!/usr/bin/env python3
"""Baseline, source manifests and the committed accounting.

The baseline is written before the import, so its numbers measure what is
actually there, not what the plan hoped for. The manifests are the
source-of-truth accounting for the two ferrata sources, in the same shape as the
climbing manifests.
"""

from __future__ import annotations

import json
import os

from .common import (
    OUT_DIR,
    OSM_RAW,
    REPORTS,
    ROOT,
    SEED_DIR,
    SOURCE_REGISTRY,
    ensure_dirs,
    now,
    read_json,
    write_json,
)

# Measured from the OSM taginfo API on 2026-12-09. Kept as a constant so the
# baseline states when it was measured instead of implying a live count.
TAGINFO = {
    "measured": "2026-12-09",
    "highway_via_ferrata": 5173,
    "highway_via_ferrata_ways": 5063,
    "highway_via_ferrata_nodes": 106,
    "route_via_ferrata": 334,
    "route_via_ferrata_relations": 327,
    "via_ferrata_scale": 5839,
    "via_ferrata_key": 555,
    "via_ferrata_start": 0,
}

DIRECTORIES = (
    ("klettersteig.de", 2597, "copyright reserved; no bulk reuse", "link target only"),
    ("Via Peaks", 1200, "CGU forbids automated extraction", "link target only"),
    ("Pick a Peak", 1637, "terms not verified (HTTP 403)", "link target only"),
    ("Ferrata GO", 941, "no licence found", "link target only"),
    ("bergsteigen.com", 1140, "AGB reserves reuse", "link target only"),
    ("Outdooractive", 6100, "API terms forbid redistribution", "link target only"),
    ("SAT Trentino cadastre", 69, "ODbL 1.0", "permitted: seed list"),
)


def _repository_rows() -> int:
    total = 0
    shard_dir = os.path.join(OUT_DIR, "routes")
    for name in os.listdir(shard_dir) if os.path.isdir(shard_dir) else []:
        if not name.endswith(".json"):
            continue
        payload = read_json(os.path.join(shard_dir, name), {}) or {}
        total += len(payload.get("items") or {})
    return total


def write_baseline() -> dict:
    ensure_dirs(REPORTS)
    osm_summary = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}
    rows = _repository_rows()
    lines = [
        "# Via ferrata baseline",
        "",
        f"Written {now()[:10]} before the canonical build.",
        "",
        "## What exists in Terrane today",
        "",
        "- There is no server database. The app is static; data is committed JSON plus the R2 cell store.",
        "- `src/data/categories.json` has no ferrata category, and no ferrata source feeds a map cell.",
        f"- Published via ferrata rows in the repository: **{rows:,}**.",
        "- `scripts/climbing/osm.py` drops ferrata rows from the climbing catalogue and counts them as",
        "  `indoor_or_via_ferrata`. That count is the only trace of ferrata data before this pipeline.",
        "",
        "## Measured OSM volume",
        "",
        f"Source: the OSM taginfo API, read {TAGINFO['measured']}.",
        "",
        "| Tag | Elements |",
        "| --- | ---: |",
        f"| `highway=via_ferrata` | {TAGINFO['highway_via_ferrata']:,} ({TAGINFO['highway_via_ferrata_ways']:,} ways, {TAGINFO['highway_via_ferrata_nodes']:,} nodes) |",
        f"| `route=via_ferrata` | {TAGINFO['route_via_ferrata']:,} ({TAGINFO['route_via_ferrata_relations']:,} relations) |",
        f"| `via_ferrata_scale` | {TAGINFO['via_ferrata_scale']:,} |",
        f"| `via_ferrata` key | {TAGINFO['via_ferrata_key']:,} |",
        f"| `via_ferrata:start` | {TAGINFO['via_ferrata_start']:,} (the tag does not exist) |",
        "",
        "The mapping is section-based: a route is usually several ways, and only 327 route",
        "relations name one. The canonical unit is therefore a route assembled from its",
        "sections, never a single OSM element.",
        "",
        "## Directories and their terms",
        "",
        "| Source | Routes | Terms | Use |",
        "| --- | ---: | --- | --- |",
    ]
    for name, count, terms, use in DIRECTORIES:
        lines.append(f"| {name} | {count:,} | {terms} | {use} |")
    lines += [
        "",
        "No directory in the table above may be copied in bulk. They are discovery and",
        "link-out targets. A route found there is published only when a permitted source",
        "confirms its name and position.",
        "",
        "## OpenStreetMap",
        "",
        f"- Extracts parsed: {osm_summary.get('parsed', 0):,} of {osm_summary.get('planned', 0):,} planned.",
        f"- Raw ferrata-tagged features: {osm_summary.get('rawFeatures', 0):,}.",
        f"- Rows kept: {osm_summary.get('rows', 0):,}.",
        f"- Rejected, by reason: {json.dumps(osm_summary.get('rejected') or {}, ensure_ascii=False)}.",
        "",
        "## Named gaps before any import",
        "",
        "- An OSM tag is evidence. Its absence is not evidence of absence.",
        "- A world pass cannot keep the planet on disk. The reader deletes each extract after two passes.",
        "- A route without a name cannot publish. An unnamed mapped section stays unconfirmed.",
        "- No specialist directory grants bulk reuse, so a directory route that OSM lacks waits for a",
        "  permitted official page before it can be published.",
        "- Existence is not access.",
        "",
    ]
    with open(os.path.join(REPORTS, "baseline.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))
    payload = {
        "generated": now(),
        "repositoryRows": rows,
        "taginfo": TAGINFO,
        "osm": osm_summary,
    }
    write_json(os.path.join(REPORTS, "baseline.json"), payload)
    return payload


def _manifest(source, *, raw, fetched, placed, rejected, extra) -> dict:
    payload = {
        "id": source.get("id", ""),
        "name": source.get("name", ""),
        "licence": source.get("licence", ""),
        "family": source.get("family", "ferrata"),
        "coverage": source.get("coverage", ""),
        "endpoint": source.get("endpoint", ""),
        "cadence": source.get("cadence", ""),
        "expected": source.get("expected"),
        "gate": source.get("gate"),
        "note": source.get("note", ""),
        "fetchedAt": now(),
        "updated": now()[:10],
        "raw": raw,
        "fetched": fetched,
        "placed": placed,
        "rejected": rejected,
        "unaccounted": fetched - placed - sum(rejected.values()),
        **extra,
    }
    write_json(os.path.join(ROOT, "data", "sources", f"{source.get('id')}.json"), payload)
    return payload


def write_source_manifests(osm_summary: dict, meta: dict) -> dict:
    ensure_dirs()
    registry = {
        row["id"]: row
        for row in (read_json(SOURCE_REGISTRY, {"sources": []}) or {}).get("sources", [])
    }
    rejects = osm_summary.get("rejected") or {}
    placed = int(osm_summary.get("rows") or 0)
    fetched = placed + sum(int(value or 0) for value in rejects.values())
    osm_bytes = 0
    for name in os.listdir(OSM_RAW) if os.path.isdir(OSM_RAW) else []:
        if name.endswith(".ndjson"):
            osm_bytes += os.path.getsize(os.path.join(OSM_RAW, name))

    _manifest(
        registry.get("osm_ferrata", {"id": "osm_ferrata"}),
        raw=int(osm_summary.get("rawFeatures") or 0),
        fetched=fetched,
        placed=placed,
        rejected={key: int(value or 0) for key, value in rejects.items()},
        extra={
            "bytes": osm_bytes,
            "extracts": int(osm_summary.get("parsed") or 0),
            "planned": osm_summary.get("planned"),
            "failedExtracts": osm_summary.get("failed"),
            "publishedRoutes": meta.get("published"),
        },
    )

    seed = read_json(os.path.join(SEED_DIR, "sat_trentino.json"), {}) or {}
    seed_rows = len(seed.get("routes") or [])
    _manifest(
        registry.get("sat_trentino", {"id": "sat_trentino"}),
        raw=seed_rows,
        fetched=seed_rows,
        placed=seed_rows,
        rejected={},
        extra={
            "listUrl": seed.get("listUrl"),
            "retrieved": seed.get("retrieved"),
            "publishedRoutes": meta.get("published"),
        },
    )
    return {"osmRows": placed, "satRows": seed_rows}

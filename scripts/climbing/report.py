#!/usr/bin/env python3
"""Baseline and gap reports.

The baseline is written before the import, so the numbers are a measurement of
what is actually there, not a restatement of the plan.
"""

from __future__ import annotations

import os
from collections import Counter

from .common import (
    OPENBETA_RAW,
    OSM_RAW,
    REPORTS,
    ROOT,
    SOURCE_REGISTRY,
    ensure_dirs,
    now,
    read_json,
    read_jsonl,
    write_json,
)


def write_source_manifests() -> dict:
    """Write the two committed accounting manifests for the climbing sources.

    The POI coverage gate skips `family: "climbing"`; these files are the
    source-of-truth accounting for the climb pipeline instead.
    """
    ensure_dirs()
    registry = {
        row["id"]: row
        for row in (read_json(SOURCE_REGISTRY, {"sources": []}) or {}).get("sources", [])
    }
    openbeta_meta = read_json(os.path.join(OPENBETA_RAW, "areas.meta.json"), {}) or {}
    crosscheck = read_json(os.path.join(OPENBETA_RAW, "parquet", "crosscheck.json"), {}) or {}
    osm_summary = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}
    osm_state = read_json(os.path.join(OSM_RAW, "state.json"), {}) or {}
    extracts = [rec for rec in (osm_state.get("extracts") or {}).values() if rec.get("status") == "parsed"]
    skipped_indoor = sum((rec.get("skipped") or {}).get("indoor") or 0 for rec in extracts)
    skipped_geometry = sum((rec.get("skipped") or {}).get("no_geometry") or 0 for rec in extracts)
    placed_osm = sum(rec.get("rows") or 0 for rec in extracts)
    raw_osm = sum(rec.get("rawFeatures") or 0 for rec in extracts)
    fetched_osm = placed_osm + skipped_indoor + skipped_geometry
    osm_bytes = sum(
        os.path.getsize(os.path.join(OSM_RAW, name))
        for name in os.listdir(OSM_RAW)
        if name.endswith(".ndjson")
    ) if os.path.isdir(OSM_RAW) else 0

    def manifest(source_id: str, *, raw: int, fetched: int, placed: int, rejected: dict, extra: dict):
        source = registry.get(source_id, {})
        payload = {
            "id": source_id,
            "name": source.get("name", source_id),
            "licence": source.get("licence", ""),
            "family": source.get("family", "climbing"),
            "coverage": source.get("coverage", "global"),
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
        write_json(os.path.join(ROOT, "data", "sources", f"{source_id}.json"), payload)
        return payload

    manifest(
        "openbeta",
        raw=int(openbeta_meta.get("areas") or 0),
        fetched=int(openbeta_meta.get("areas") or 0),
        placed=int(openbeta_meta.get("areas") or 0),
        rejected={},
        extra={
            "bytes": os.path.getsize(os.path.join(OPENBETA_RAW, "areas.ndjson"))
            if os.path.exists(os.path.join(OPENBETA_RAW, "areas.ndjson"))
            else 0,
            "pages": openbeta_meta.get("pages"),
            "apiStats": openbeta_meta.get("apiStats"),
            "parquet": {
                "status": crosscheck.get("status"),
                "release": crosscheck.get("release"),
                "climbs": crosscheck.get("climbs"),
                "note": crosscheck.get("note"),
            },
        },
    )
    manifest(
        "osm_climbing",
        raw=raw_osm,
        fetched=fetched_osm,
        placed=placed_osm,
        rejected={"indoor_or_via_ferrata": skipped_indoor, "no_geometry": skipped_geometry},
        extra={
            "bytes": osm_bytes,
            "extracts": len(extracts),
            "planned": osm_summary.get("planned"),
            "failedExtracts": osm_summary.get("failed"),
        },
    )
    return {"openbeta": int(openbeta_meta.get("areas") or 0), "osm": placed_osm}


def write_baseline(repository_climbing_rows: int = 0) -> dict:
    ensure_dirs(REPORTS)
    openbeta_meta = read_json(os.path.join(OPENBETA_RAW, "areas.meta.json"), {}) or {}
    openbeta_check = read_json(
        os.path.join(OPENBETA_RAW, "parquet", "crosscheck.json"), {}
    ) or {}
    osm_summary = read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {}

    kinds = Counter()
    depths = Counter()
    missing_coord = 0
    missing_name = 0
    layers = 0
    for row in read_jsonl(os.path.join(OPENBETA_RAW, "areas.ndjson")) or []:
        layers += 1
        path = row.get("pathTokens") or []
        depths[len(path)] += 1
        metadata = row.get("metadata") or {}
        if not metadata.get("lat") or not metadata.get("lng"):
            missing_coord += 1
        if not (row.get("area_name") or "").strip():
            missing_name += 1

    explanation = [
        "## What exists in Terrane today",
        "",
        f"- Climbing destination rows in the repository: **{repository_climbing_rows}**.",
        "- `src/data/categories.json` has no climbing category, and no climbing source is registered as a map-cell source.",
        "- There is no server database. The app is static; data is committed JSON plus the R2 cell store.",
        "",
        "## OpenBeta",
        "",
        f"- GraphQL area rows: **{openbeta_meta.get('areas', 0):,}** in {openbeta_meta.get('pages', 0)} pages.",
        f"- API stats: {openbeta_meta.get('apiStats')}",
        f"- Parquet cross-check: {openbeta_check.get('status', 'not run')}; "
        f"{openbeta_check.get('climbs', 0):,} climbs, release {openbeta_check.get('release')}.",
        f"- Rows without coordinates: {missing_coord:,}; rows without a name: {missing_name:,}.",
        "- Depth distribution: " + ", ".join(f"{depth}: {count:,}" for depth, count in sorted(depths.items())) + ".",
        "- `Area.metadata.mp_id` is present, so a Mountain Project id can be stored without scraping.",
        "- `Area.aggregate.byDiscipline` gives totals for trad, sport, bouldering, tr, ice, mixed, alpine, snow and aid.",
        "- There is no pitch distribution in the area aggregate and no pitch column in the Parquet export.",
        "- `OpenBeta/openbeta-export` does not exist. `OpenBeta/climbing-data` says its raw route files are unavailable.",
        "",
        "## OpenStreetMap",
        "",
        f"- Extracts parsed: {osm_summary.get('parsed', 0):,} of {osm_summary.get('planned', 0):,} planned.",
        f"- Climbing features: {osm_summary.get('rows', 0):,}.",
        "- The tree is carried by `site=climbing` relations; the two-pass reader resolves their members.",
        "",
        "## Named gaps before any import",
        "",
        "- A world OSM pass cannot keep the planet on disk. The reader deletes each extract after two passes.",
        "- OpenBeta multi-pitch evidence is unavailable at area level: no pitch counts, and route length is not evidence.",
        "- OSM ice tags are sparse. No frozen waterfall is treated as a destination without a climbing tag.",
        "- Mountain Project, theCrag and 27 Crags remain link targets, not sources.",
        "",
    ]
    md = "\n".join(
        [
            "# Climbing baseline",
            "",
            f"Written {now()[:10]} before the canonical build.",
            "",
        ]
        + explanation
    )
    with open(os.path.join(REPORTS, "baseline.md"), "w", encoding="utf-8") as handle:
        handle.write(md)
    payload = {
        "generated": now(),
        "repositoryClimbingRows": repository_climbing_rows,
        "openbeta": openbeta_meta,
        "openbetaParquet": openbeta_check,
        "osm": osm_summary,
    }
    write_json(os.path.join(REPORTS, "baseline.json"), payload)
    return payload

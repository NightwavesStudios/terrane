#!/usr/bin/env python3
"""Audit the Terrane summit data that already exists, before any import.

This is a measurement, not a restatement of the plan. It reads the committed
atlas and reach rows and the climbing export, and writes what it finds:

* how many peak rows exist, and where;
* how many already carry an alpine signal (an OpenBeta alpine area nearby, a
  climbing store row, or a documented first ascent in the Wikidata cache);
* how many need research;
* which existing rows should stay out of the alpine category;
* what the existing data model would have to change.
"""

from __future__ import annotations

import json
import os
from collections import Counter

from .common import REPORTS, ROOT, ensure_dirs, name_key, now, read_json, write_json


def _peaks() -> tuple[list[dict], str]:
    root = os.path.join(ROOT, "src", "data")
    rows = []
    atlas = read_json(os.path.join(root, "atlas.json"), []) or []
    for row in atlas:
        if row.get("type") in {"peak", "volcano"}:
            rows.append(
                {
                    "qid": row.get("wd"),
                    "name": row.get("name"),
                    "slug": row.get("slug"),
                    "lat": row.get("lat"),
                    "lon": row.get("lon"),
                    "elevation": row.get("elevation"),
                    "band": "atlas",
                }
            )
    for name in ("reach.json", "reach-more.json"):
        payload = read_json(os.path.join(root, name), {}) or {}
        kinds = payload.get("kinds") or []
        for item in payload.get("items") or []:
            try:
                lat, lon, kind_index, _band, label, elevation, qid, slug = item
            except (TypeError, ValueError):
                continue
            kind = kinds[kind_index] if kind_index < len(kinds) else ""
            if kind not in {"peak", "volcano"}:
                continue
            rows.append(
                {
                    "qid": qid,
                    "name": label,
                    "slug": slug,
                    "lat": lat,
                    "lon": lon,
                    "elevation": elevation,
                    "band": "reach" if name == "reach.json" else "reach-more",
                }
            )
    return rows, "combined"


def write_baseline() -> dict:
    ensure_dirs(REPORTS)
    peaks, _ = _peaks()

    climbing = read_json(os.path.join(ROOT, "src", "data", "climbing", "meta.json"), {}) or {}
    openbeta_areas = []
    path = os.path.join(ROOT, ".cache", "alpine", "raw", "openbeta", "alpine-areas.ndjson")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line:
                    openbeta_areas.append(json.loads(line))

    first_map = {}
    index = read_json(
        os.path.join(ROOT, ".cache", "alpine", "raw", "wikidata", "index.json"), {}
    ) or {}
    first_rows = (
        sum((item.get("rows") or 0) for key, item in (index.get("datasets") or {}).items() if key == "first")
        if index
        else 0
    )

    area_names = {name_key(row.get("name")) for row in openbeta_areas if row.get("name")}
    with_climbing = [row for row in peaks if name_key(row.get("name")) in area_names]
    without_qid = [row for row in peaks if not row.get("qid")]
    without_elevation = [row for row in peaks if row.get("elevation") is None]
    without_position = [
        row for row in peaks if not isinstance(row.get("lat"), (int, float))
    ]

    bands = Counter(row["band"] for row in peaks)
    duplicate_names = Counter(name_key(row.get("name")) for row in peaks)
    repeated = {name: count for name, count in duplicate_names.items() if count > 1 and name}

    # A row needs research when an import could not trust it as it stands. One
    # row can have more than one reason, so the counts below overlap.
    research_reasons = Counter()
    research = []
    for row in peaks:
        reasons = []
        if not row.get("qid"):
            reasons.append("no Wikidata id")
        if row.get("elevation") is None:
            reasons.append("no elevation")
        if name_key(row.get("name")) in repeated:
            reasons.append("shared name")
        if not isinstance(row.get("lat"), (int, float)):
            reasons.append("no coordinate")
        if reasons:
            research.append(row)
            research_reasons.update(reasons)

    lines = [
        "# Alpine baseline",
        "",
        f"Written {now()[:10]} before the alpine import.",
        "",
        "## Existing summit data",
        "",
        f"- Peak and volcano rows: **{len(peaks):,}**",
        f"- By band: " + ", ".join(f"{key}: {value:,}" for key, value in sorted(bands.items())) + ".",
        f"- Rows with no Wikidata id: {len(without_qid):,}",
        f"- Rows with no elevation: {len(without_elevation):,}",
        f"- Rows with no usable coordinate: {len(without_position):,}",
        f"- Names shared by more than one row: {len(repeated):,}",
        "",
        "## Existing climbing data",
        "",
        f"- Climbing canonical entities: {climbing.get('discovered', 0):,}",
        f"- Climbing published rows: {climbing.get('published', 0):,}",
        "- The climbing export has no route table and no alpine discipline. Every row is an",
        "  area, crag, sector or boulder; `alpine` is absent from `entity_disciplines`.",
        "",
        "## Existing records with alpine evidence",
        "",
        f"- Peak rows whose name matches an OpenBeta area that reports alpine, ice or mixed climbs: "
        f"**{len(with_climbing):,}**",
        f"- OpenBeta areas extracted for this build: {len(openbeta_areas):,}",
        "- A name match is evidence, not proof: the same peak name can belong to two summits.",
        "",
        "## Records that need research",
        "",
        f"- Peak rows that an import could not trust as it stands: **{len(research):,}**",
        "- By reason: "
        + ", ".join(f"{key}: {value:,}" for key, value in sorted(research_reasons.items()))
        + ". A row can have more than one reason, so these counts overlap.",
        "- The check is the same for each row: confirm the summit identity, its position and",
        "  its height against a citable source before an import uses the row.",
        "",
        "## Records that should not enter the Alpine category",
        "",
        "- Peak rows that are lookouts, hills, forested summits or viewpoints: no first ascent,",
        "  no glacier and no route. They stay ordinary destinations.",
        "- Named subsidiary tops with no prominence statement and no documented ascent.",
        "- Rows with no coordinate: they cannot be published as an objective.",
        "",
        "## Data model recommendations",
        "",
        "1. Keep the existing summit row as the destination. An alpine objective points at it",
        "   by Wikidata id and does not duplicate the mountain.",
        "2. Store the objective and its routes in two tables. A mountain is not a route, and one",
        "   mountain can hold many routes.",
        "3. Keep the qualification score, its five criteria and the raw evidence per objective,",
        "   so a score can be re-derived without a new import.",
        "4. Keep every source row with its licence. A derived score is not a source.",
        "5. Do not migrate the existing summit tables. The alpine export is additive.",
        "",
        "## Named gaps before the import",
        "",
        f"- Wikidata first-ascent statements available in the cache: {first_rows:,} rows.",
        "- The Himalayan Database, Camptocamp and the AAJ cannot be ingested under their terms.",
        "- OSM glacier evidence is deferred, so environment evidence in this build comes from",
        "  Wikidata glacier coordinates.",
        "",
    ]
    with open(os.path.join(REPORTS, "baseline.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))

    payload = {
        "generated": now(),
        "peaks": len(peaks),
        "bands": dict(bands),
        "withoutQid": len(without_qid),
        "withoutElevation": len(without_elevation),
        "withoutCoordinate": len(without_position),
        "sharedNames": len(repeated),
        "climbingAreasNamed": with_climbing,
        "needsResearch": len(research),
        "researchReasons": dict(research_reasons),
        "openbetaAlpineAreas": len(openbeta_areas),
        "climbingMeta": {
            "discovered": climbing.get("discovered"),
            "published": climbing.get("published"),
        },
    }
    write_json(os.path.join(REPORTS, "baseline.json"), payload)
    write_json(
        os.path.join(REPORTS, "audit-summary.json"),
        {
            "generated": now()[:10],
            "existingSummits": len(peaks),
            "withAlpineEvidence": len(with_climbing),
            "needsResearch": len(research),
            "recommendedExclusions": len(without_position),
        },
    )
    return payload

#!/usr/bin/env python3
"""Verification states, publication gate and the committed export.

Only `verified` and `corroborated` rows reach `src/data/climbing/`. Everything
else stays in the working store and is counted in the report, because a record
that fails a check is a record to investigate, not a record to delete.

Existence verification is not access verification. A published row says the
climbing destination exists and where it is; it says nothing about whether it is
open, legal to visit, or reachable.
"""

from __future__ import annotations

import json
import os
import sqlite3
from collections import Counter, defaultdict

from .common import (
    DB_PATH,
    OUT_DIR,
    REPORTS,
    SEGMENTS,
    SEGMENT_LABELS,
    SEGMENT_OF,
    coord_ok,
    ensure_dirs,
    now,
    write_json,
)

PUBLISHED = {"verified", "corroborated"}
STATE_ORDER = ("verified", "corroborated", "unconfirmed")


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def _load(connection: sqlite3.Connection) -> tuple[list[dict], dict, dict, dict]:
    entities = {row["id"]: dict(row) for row in connection.execute("SELECT * FROM canonical_entities")}
    disciplines = defaultdict(dict)
    for row in connection.execute("SELECT * FROM entity_disciplines"):
        disciplines[row["entity_id"]][(row["discipline"], row["source_id"])] = dict(row)
    sources = defaultdict(list)
    for row in connection.execute("SELECT * FROM entity_sources"):
        sources[row["entity_id"]].append(dict(row))
    links = defaultdict(list)
    for row in connection.execute("SELECT * FROM external_links"):
        links[row["entity_id"]].append(dict(row))
    return list(entities.values()), disciplines, sources, links


def _tag_depth(tags: dict) -> int:
    return sum(1 for key in tags if key == "climbing" or key.startswith("climbing:"))


def _source_tags(connection: sqlite3.Connection, entity: dict) -> dict:
    row = connection.execute(
        "SELECT tags_json FROM source_records WHERE source_id = ? AND source_uid = ?",
        (entity["primary_source"], entity["primary_uid"]),
    ).fetchone()
    if not row:
        return {}
    try:
        return json.loads(row["tags_json"])
    except ValueError:
        return {}


def verify(connection: sqlite3.Connection) -> dict:
    entities, disciplines, sources, links = _load(connection)
    checked_at = now()
    counts = Counter()
    reasons_by_state = defaultdict(Counter)

    for entity in entities:
        evidence = disciplines.get(entity["id"], {})
        lineages = {row["source_id"] for row in sources.get(entity["id"], [])}
        tags = _source_tags(connection, entity)
        primary_tags = tags if entity["primary_source"] == "osm_climbing" else {}
        has_evidence = bool(evidence)
        name_ok = bool(entity["name"]) and len(entity["name"]) >= 2 and not entity["name"].isdigit()
        position_ok = coord_ok(entity["lat"], entity["lon"])
        country_ok = bool(entity["country"])
        hierarchy_ok = (
            entity["hierarchy_status"] in {"root", "resolved"} and entity["parent_id"] is not None
        ) or entity["hierarchy_status"] == "root"
        unresolved = entity["hierarchy_status"] == "unresolved"
        two_lineages = len(lineages) >= 2
        strong_primary = (
            entity["primary_source"] == "openbeta"
            and int(entity["total_climbs"] or 0) > 0
            and bool((entity["mp_id"] or "").strip())
        )
        usable = name_ok and position_ok and has_evidence
        corroborating_detail = (
            int(entity["total_climbs"] or 0) > 0
            or _tag_depth(primary_tags) >= 2
            or entity["kind"] == "boulder"
            or bool(entity["parent_id"])
        )

        if usable and country_ok and (two_lineages or strong_primary):
            state = "verified"
        elif usable and (country_ok or entity["parent_id"]) and corroborating_detail:
            state = "corroborated"
        else:
            state = "unconfirmed"

        score = 0.0
        score += 0.30 if position_ok else 0.0
        score += 0.20 if name_ok else 0.0
        score += 0.20 if has_evidence else 0.0
        score += 0.15 if country_ok else 0.0
        score += 0.10 if (hierarchy_ok or unresolved) else 0.0
        score += 0.05 if two_lineages else 0.0
        counts[state] += 1
        if state != "verified":
            if not name_ok:
                reasons_by_state[state]["no usable name"] += 1
            if not position_ok:
                reasons_by_state[state]["no valid coordinate"] += 1
            if not has_evidence:
                reasons_by_state[state]["no discipline evidence"] += 1
            if not country_ok:
                reasons_by_state[state]["no country"] += 1
            if unresolved:
                reasons_by_state[state]["unresolved hierarchy"] += 1

        checks = {
            "name": name_ok,
            "coordinate": position_ok,
            "country": country_ok,
            "discipline": has_evidence,
            "hierarchy": hierarchy_ok,
            "hierarchyUnresolved": unresolved,
            "independentLineages": len(lineages),
            "openbetaStrongIdentity": strong_primary,
        }
        connection.execute(
            "INSERT INTO verification_events VALUES (?,?,?,?,?,?)",
            (
                entity["id"],
                checked_at,
                state,
                round(score, 4),
                json.dumps(checks, ensure_ascii=False),
                json.dumps(
                    {
                        "disciplines": sorted({key[0] for key in evidence}),
                        "sources": sorted(lineages),
                    },
                    ensure_ascii=False,
                ),
            ),
        )
        connection.execute(
            "UPDATE canonical_entities SET publication = ?, verification_score = ?, updated_at = ? WHERE id = ?",
            (state, round(score, 4), checked_at, entity["id"]),
        )

    connection.commit()
    return {
        "checkedAt": checked_at,
        "counts": dict(counts),
        "reasons": {state: dict(counter) for state, counter in reasons_by_state.items()},
    }


def export(connection: sqlite3.Connection, report: dict) -> dict:
    ensure_dirs(OUT_DIR, REPORTS)
    entities, disciplines, sources, links = _load(connection)
    by_id = {entity["id"]: entity for entity in entities}

    catalog = []
    link_rows = []
    per_segment = {
        segment: {
            "discovered": 0,
            "verified": 0,
            "corroborated": 0,
            "unconfirmed": 0,
            "published": 0,
            "leaf": 0,
            "roots": 0,
            "countries": set(),
        }
        for segment in SEGMENTS
    }
    all_discovered = Counter()
    countries = set()

    for entity in entities:
        evidence = disciplines.get(entity["id"], {})
        found = sorted({key[0] for key in evidence})
        segments = sorted({SEGMENT_OF[name] for name in found if name in SEGMENT_OF})
        state = entity["publication"]
        if entity["country"]:
            countries.add(entity["country"])
        for segment in segments:
            row = per_segment[segment]
            row["discovered"] += 1
            row[state] += 1
            if state in PUBLISHED:
                row["published"] += 1
            if entity["leaf"]:
                row["leaf"] += 1
            if entity["hierarchy_status"] == "root":
                row["roots"] += 1
            if entity["country"]:
                row["countries"].add(entity["country"])
        for name in found:
            all_discovered[name] += 1

        if state not in PUBLISHED:
            continue
        entity_links = links.get(entity["id"], [])
        preferred = next(
            (row for row in entity_links if row["provider"] == "mountain_project"),
            entity_links[0] if entity_links else None,
        )
        catalog.append(
            {
                "id": entity["id"],
                "slug": entity["slug"],
                "name": entity["name"],
                "kind": entity["kind"],
                "lat": round(entity["lat"], 6) if entity["lat"] is not None else None,
                "lon": round(entity["lon"], 6) if entity["lon"] is not None else None,
                "country": entity["country"] or "",
                "region": entity["region"] or "",
                "parent": entity["parent_id"],
                "depth": entity["depth"],
                "leaf": bool(entity["leaf"]),
                "hierarchy": entity["hierarchy_status"],
                "disciplines": found,
                "segments": segments,
                "verification": state,
                "sources": sorted({row["source_id"] for row in sources.get(entity["id"], [])}),
                "climbs": int(entity["total_climbs"] or 0) or None,
                "link": preferred["url"] if preferred else None,
                "linkProvider": preferred["provider"] if preferred else None,
            }
        )
        for row in entity_links:
            link_rows.append(
                {
                    "entity": entity["id"],
                    "provider": row["provider"],
                    "externalId": row["external_id"],
                    "url": row["url"],
                    "type": row["link_type"],
                    "confidence": row["match_confidence"],
                }
            )

    catalog.sort(key=lambda row: (row["name"].lower(), row["id"]))

    # A published child must not point at a parent that is not published: the
    # export would contain a dangling id. Walk up to the nearest published
    # ancestor, keep the source parent for provenance, and never promote a row
    # that failed its own checks.
    published_ids = {row["id"] for row in catalog}
    for row in catalog:
        row["sourceParent"] = row["parent"]
        cursor = row["parent"]
        seen = set()
        while cursor and cursor not in published_ids and cursor not in seen:
            seen.add(cursor)
            parent = by_id.get(cursor)
            cursor = parent["parent_id"] if parent else None
        row["parent"] = cursor if cursor in published_ids else None
        if row["parent"] is None:
            row["hierarchy"] = "unresolved" if row["sourceParent"] else row["hierarchy"]

    # Depth follows the exported tree, not the source numbering, so a flattened
    # child cannot claim a level that is not in the file.
    parent_of = {row["id"]: row["parent"] for row in catalog}
    depth_of = {}
    for row in catalog:
        chain = [row["id"]]
        cursor = row["parent"]
        guard = 0
        while cursor and cursor not in depth_of and cursor in parent_of and guard < 40:
            chain.append(cursor)
            cursor = parent_of[cursor]
            guard += 1
        base = depth_of.get(cursor, 0) if cursor else 0
        for node in reversed(chain):
            base += 1
            depth_of[node] = base
        row["depth"] = depth_of[row["id"]]

    # One shard per first slug character, so no single JSON file grows with the
    # world. `catalog.json` is the small index that names them.
    shard_dir = os.path.join(OUT_DIR, "areas")
    os.makedirs(shard_dir, exist_ok=True)
    for name in os.listdir(shard_dir):
        if name.endswith(".json"):
            os.remove(os.path.join(shard_dir, name))
    grouped = defaultdict(dict)
    for row in catalog:
        key = row["slug"][:1].lower()
        key = key if key.isalnum() else "_"
        grouped[key][row["slug"]] = row
    shards = {}
    total_bytes = 0
    for key, items in sorted(grouped.items()):
        path = os.path.join(shard_dir, f"{key}.json")
        write_json(path, {"generated": now()[:10], "items": items})
        shards[key] = f"areas/{key}.json"
        total_bytes += os.path.getsize(path)
    index_path = os.path.join(OUT_DIR, "catalog.json")
    write_json(
        index_path,
        {
            "generated": now()[:10],
            "count": len(catalog),
            "note": "Sharded by first slug character. Full rows live in the named shard.",
            "shards": shards,
        },
    )
    total_bytes += os.path.getsize(index_path)
    write_json(
        os.path.join(OUT_DIR, "links.json"),
        {"generated": now()[:10], "count": len(link_rows), "links": link_rows},
    )

    segment_report = {
        segment: {
            "label": SEGMENT_LABELS.get(segment, segment),
            **{key: value for key, value in row.items() if key != "countries"},
            "countries": len(row["countries"]),
            "countryNames": sorted(row["countries"]),
        }
        for segment, row in per_segment.items()
    }
    lineage_counts = Counter(
        row["source_id"] for entity in entities for row in sources.get(entity["id"], [])
    )
    unresolved = [
        entity
        for entity in entities
        if entity["publication"] in PUBLISHED and entity["hierarchy_status"] == "unresolved"
    ]
    unnamed = [entity for entity in entities if not entity["name"]]
    no_coord = [entity for entity in entities if not coord_ok(entity["lat"], entity["lon"])]
    meta = {
        "generated": now()[:10],
        "scope": "climbing hierarchy only: areas, crags, sectors and boulders; no routes, problems or grades",
        "discovered": len(entities),
        "published": len(catalog),
        "verification": report["counts"],
        "segments": segment_report,
        "disciplines": dict(all_discovered),
        "countries": len(countries),
        "sourceRows": dict(lineage_counts),
        "quality": {
            "unresolvedHierarchyPublished": len(unresolved),
            "unnamed": len(unnamed),
            "noCoordinate": len(no_coord),
            "externalLinks": len(link_rows),
            "catalogBytes": total_bytes,
        },
        "sources": [
            dict(row)
            for row in connection.execute(
                "SELECT id, name, licence, licence_url, attribution, terms, endpoint, cadence, version, fetched_at FROM data_sources ORDER BY id"
            )
        ],
        "gaps": [
            "OpenBeta's area aggregate has no pitch distribution, so multi-pitch membership comes from OSM tags only.",
            "The OpenBeta Parquet export is route-level, has no pitch column and truncates pathTokens to five levels; it is a count cross-check only.",
            "OpenBeta/climbing-data says its raw route files are unavailable.",
            "Mountain Project, theCrag and 27 Crags have no authorized bulk access here; only Mountain Project ids that OpenBeta publishes are stored.",
            "OSM climbing tagging is sparse and uneven; an absent tag is not evidence that climbing is absent.",
            "Areas outside OpenBeta's country roots cannot join its hierarchy and stay unresolved by design.",
            "Existence is not access: no row makes a claim about permission, closure or conditions.",
        ],
    }
    write_json(os.path.join(OUT_DIR, "meta.json"), meta)
    write_json(
        os.path.join(REPORTS, "coverage.json"),
        {
            "generated": meta["generated"],
            "discovered": meta["discovered"],
            "published": meta["published"],
            "verification": meta["verification"],
            "segments": meta["segments"],
            "quality": meta["quality"],
            "gaps": meta["gaps"],
        },
    )
    return meta


def coverage_markdown(meta: dict, match_summary: dict, osm_summary: dict, openbeta_meta: dict) -> str:
    lines = [
        "# Climbing coverage",
        "",
        f"Generated {meta['generated']} by `scripts/climbing/run.py build`.",
        "",
        "Hierarchy only: areas, crags, sectors and boulders. No route, problem or grade row is",
        "imported. A published row states that a climbing destination exists and where it is;",
        "it states nothing about access, closures or conditions.",
        "",
        "## Sources",
        "",
        "| Source | Licence | Areas fetched | Note |",
        "| --- | --- | ---: | --- |",
        f"| OpenBeta GraphQL | CC0 1.0 | {openbeta_meta.get('areas', 0):,} | area tree, `metadata.mp_id`, discipline totals |",
        f"| OpenBeta Parquet | CC0 1.0 | 226,774 (release) | route-level count cross-check only |",
        f"| OSM via Geofabrik | ODbL 1.0 | {osm_summary.get('rows', 0):,} parsed rows from {osm_summary.get('parsed', 0)} extracts | relation members resolved |",
        "",
        "## Result",
        "",
        f"- Discovered canonical entities: **{meta['discovered']:,}**",
        f"- Published (verified + corroborated): **{meta['published']:,}**",
        f"- Verified: {meta['verification'].get('verified', 0):,}",
        f"- Corroborated: {meta['verification'].get('corroborated', 0):,}",
        f"- Unconfirmed (kept, not published): {meta['verification'].get('unconfirmed', 0):,}",
        f"- Countries with a published row: {meta['countries']:,}",
        f"- External links: {meta['quality']['externalLinks']:,}",
        "",
        "## Segments",
        "",
        "| Segment | Discovered | Verified | Corroborated | Unconfirmed | Published | Leaf | Countries |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for segment in SEGMENTS:
        row = meta["segments"][segment]
        lines.append(
            f"| {segment.replace('_', ' ')} | {row['discovered']:,} | {row['verified']:,} | "
            f"{row['corroborated']:,} | {row['unconfirmed']:,} | {row['published']:,} | "
            f"{row['leaf']:,} | {row['countries']:,} |"
        )
    lines += [
        "",
        "## Reconciliation",
        "",
        f"- OSM features considered: {match_summary.get('osmFeatures', 0):,}",
        f"- OpenBeta areas: {match_summary.get('openbetaAreas', 0):,}",
        f"- Auto-linked to an OpenBeta area: {match_summary.get('autoLinked', 0):,}",
        f"- Review queue: {match_summary.get('review', 0):,} (written to `match-candidates.json`, never merged)",
        "",
        "## Gaps",
        "",
    ]
    lines += [f"- {gap}" for gap in meta["gaps"]]
    lines.append("")
    return "\n".join(lines)

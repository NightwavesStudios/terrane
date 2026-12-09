#!/usr/bin/env python3
"""Verification, publication gate, committed export and reports.

Only `verified` and `corroborated` objectives with a score of 70 or more are
published. Everything else stays in the working store and is counted, because a
record that fails a check is a record to investigate, not a record to delete.

Existence verification is not access verification. A published row says the
objective and its routes exist and where they are; it says nothing about
permission, season, closure or conditions.
"""

from __future__ import annotations

import json
import os
import sqlite3
from collections import Counter, defaultdict

from .common import DB_PATH, OUT_DIR, REPORTS, ensure_dirs, now, write_json

PUBLISH_SCORE = 70.0
PUBLISHED_STATES = {"verified", "corroborated"}
TIERS = ("1", "2", "3")


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def _region_of(points: list[tuple[str, float, float]], atlas) -> dict[str, str]:
    """State or province for published rows only, from Natural Earth (public domain)."""
    out: dict[str, str] = {}
    for objective_id, lat, lon in points:
        try:
            located = atlas.locate(lat, lon)
        except Exception:  # noqa: BLE001 - one failed lookup must not stop a build
            continue
        if located.get("region"):
            out[objective_id] = located["region"]
    return out


def _scalar(connection: sqlite3.Connection, query: str) -> int:
    row = connection.execute(query).fetchone()
    return int(row[0] or 0) if row else 0


def _band(score) -> str:
    value = float(score or 0)
    if value >= 80:
        return "80-100"
    if value >= 70:
        return "70-79"
    if value >= 50:
        return "50-69"
    return "below 50"


def export(connection: sqlite3.Connection) -> dict:
    ensure_dirs(OUT_DIR, REPORTS)
    generated = now()[:10]

    reason_counts = Counter(
        row["excluded_reason"]
        for row in connection.execute(
            "SELECT excluded_reason FROM alpine_objectives WHERE excluded_reason IS NOT NULL"
        )
    )

    # The publication gate. No source row is changed; only the derived state.
    connection.execute(
        """
        UPDATE alpine_objectives SET publication = 'published'
        WHERE excluded_reason IS NULL AND score >= ?
          AND verification IN ('verified','corroborated')
          -- No published height may rest on an unstated unit.
          AND evidence_json NOT LIKE '%(bound)%'
        """,
        (PUBLISH_SCORE,),
    )
    connection.execute(
        """
        UPDATE alpine_objectives SET publication =
          CASE WHEN excluded_reason IS NOT NULL THEN 'rejected' ELSE 'unconfirmed' END
        WHERE publication <> 'published'
        """
    )
    connection.execute(
        """
        UPDATE alpine_routes SET publication = 'published'
        WHERE objective_id IN (SELECT id FROM alpine_objectives WHERE publication = 'published')
        """
    )
    connection.commit()

    rows = connection.execute(
        "SELECT * FROM alpine_objectives WHERE publication = 'published'"
    ).fetchall()

    regions: dict[str, str] = {}
    try:
        from climbing.geography import Atlas  # noqa: E402 - offline, optional

        atlas = Atlas()
        regions = _region_of(
            [(row["id"], row["lat"], row["lon"]) for row in rows if row["lat"] is not None],
            atlas,
        )
    except Exception as err:  # noqa: BLE001 - reported, not hidden
        print(f"export: region lookup skipped ({err})", flush=True)
    for objective_id, region in regions.items():
        connection.execute(
            "UPDATE alpine_objectives SET region = ? WHERE id = ?", (region, objective_id)
        )
    connection.commit()

    objectives: dict[str, dict] = {}
    for row in connection.execute(
        "SELECT * FROM alpine_objectives WHERE publication = 'published'"
    ):
        evidence = json.loads(row["evidence_json"] or "{}")
        objectives[row["slug"]] = {
            "id": row["id"],
            "slug": row["slug"],
            "qid": row["qid"],
            "name": row["name"],
            "country": row["country"] or "",
            "region": row["region"] or "",
            "range": row["range"] or "",
            "lat": round(row["lat"], 6) if row["lat"] is not None else None,
            "lon": round(row["lon"], 6) if row["lon"] is not None else None,
            "elevation": row["elevation_m"],
            "prominence": row["prominence_m"],
            "place": row["place_slug"] or None,
            "score": row["score"],
            "tier": row["tier"],
            "verification": row["verification"],
            "firstAscent": row["first_ascent_date"] or None,
            "routes": evidence.get("routes") or 0,
            "sources": ["wikidata"] + (["openbeta"] if (evidence.get("routes") or 0) else []),
            "wikipedia": row["wikipedia"] or None,
        }

    route_rows: dict[str, list[dict]] = defaultdict(list)
    for row in connection.execute(
        "SELECT * FROM alpine_routes WHERE publication = 'published' ORDER BY name"
    ):
        parent = connection.execute(
            "SELECT slug FROM alpine_objectives WHERE id = ?", (row["objective_id"],)
        ).fetchone()
        if not parent:
            continue
        route_rows[parent["slug"]].append(
            {
                "id": row["id"],
                "objective": parent["slug"],
                "name": row["name"],
                "type": row["route_type"],
                "styles": json.loads(row["styles_json"] or "[]"),
                "grade": row["grade"],
                "gradeSystem": row["grade_system"],
                "lengthM": row["length_m"],
                "firstAscent": row["first_ascent"] or None,
                "lat": round(row["lat"], 6) if row["lat"] is not None else None,
                "lon": round(row["lon"], 6) if row["lon"] is not None else None,
                "verification": row["verification"],
                "source": "openbeta",
                "link": row["source_url"],
            }
        )

    objective_dir = os.path.join(OUT_DIR, "objectives")
    route_dir = os.path.join(OUT_DIR, "routes")
    for directory in (objective_dir, route_dir):
        os.makedirs(directory, exist_ok=True)
        for name in os.listdir(directory):
            if name.endswith(".json"):
                os.remove(os.path.join(directory, name))

    grouped: dict[str, dict] = defaultdict(dict)
    for slug, row in objectives.items():
        bucket = slug[:1].lower()
        grouped[bucket if bucket.isalnum() else "_"][slug] = row
    objective_shards = {}
    for bucket, items in sorted(grouped.items()):
        write_json(os.path.join(objective_dir, f"{bucket}.json"), {"generated": generated, "items": items})
        objective_shards[bucket] = f"objectives/{bucket}.json"

    grouped_routes: dict[str, dict] = defaultdict(dict)
    for slug, items in route_rows.items():
        bucket = slug[:1].lower()
        bucket = bucket if bucket.isalnum() else "_"
        for item in items:
            grouped_routes[bucket][item["id"]] = item
    route_shards = {}
    for bucket, items in sorted(grouped_routes.items()):
        write_json(os.path.join(route_dir, f"{bucket}.json"), {"generated": generated, "items": items})
        route_shards[bucket] = f"routes/{bucket}.json"

    links = []
    for slug, row in sorted(objectives.items()):
        if row["qid"]:
            links.append(
                {
                    "objective": slug,
                    "provider": "wikidata",
                    "externalId": row["qid"],
                    "url": f"https://www.wikidata.org/wiki/{row['qid']}",
                    "type": "identity",
                }
            )
        if row["wikipedia"]:
            links.append(
                {
                    "objective": slug,
                    "provider": "wikipedia",
                    "externalId": row["wikipedia"].rsplit("/", 1)[-1],
                    "url": row["wikipedia"],
                    "type": "article",
                }
            )
    write_json(
        os.path.join(OUT_DIR, "links.json"),
        {"generated": generated, "count": len(links), "links": links},
    )

    by_tier = Counter(row["tier"] for row in objectives.values())
    by_country = Counter(row["country"] for row in objectives.values())
    by_range = Counter(row["range"] for row in objectives.values() if row["range"])
    by_score = Counter(_band(row["score"]) for row in objectives.values())

    meta = {
        "generated": generated,
        "scope": "alpine objectives and their documented ascent routes; a route is not a mountain",
        "candidates": _scalar(connection, "SELECT count(*) FROM alpine_objectives"),
        "excluded": _scalar(
            connection, "SELECT count(*) FROM alpine_objectives WHERE excluded_reason IS NOT NULL"
        ),
        "published": len(objectives),
        "routesPublished": sum(len(items) for items in route_rows.values()),
        "routesDiscovered": _scalar(connection, "SELECT count(*) FROM alpine_routes"),
        "routesUnattached": _scalar(
            connection, "SELECT count(*) FROM alpine_routes WHERE objective_id IS NULL"
        ),
        "verification": {
            "verified": _scalar(
                connection,
                "SELECT count(*) FROM alpine_objectives WHERE publication='published' AND verification='verified'",
            ),
            "corroborated": _scalar(
                connection,
                "SELECT count(*) FROM alpine_objectives WHERE publication='published' AND verification='corroborated'",
            ),
            "unconfirmed": _scalar(
                connection, "SELECT count(*) FROM alpine_objectives WHERE verification='unconfirmed'"
            ),
            "rejected": _scalar(
                connection, "SELECT count(*) FROM alpine_objectives WHERE verification='rejected'"
            ),
        },
        "tiers": {tier: by_tier.get(tier, 0) for tier in TIERS},
        "scores": dict(by_score),
        "countries": sum(1 for key, value in by_country.items() if key and value),
        "ranges": sum(1 for key, value in by_range.items() if key and value),
        "topCountries": by_country.most_common(25),
        "topRanges": by_range.most_common(25),
        "exclusionReasons": dict(reason_counts),
        "sources": [
            dict(row)
            for row in connection.execute(
                "SELECT id, name, licence, licence_url, attribution, terms, endpoint, version, fetched_at "
                "FROM data_sources ORDER BY id"
            )
        ],
        "shards": {"objectives": objective_shards, "routes": route_shards},
        "gaps": [
            "Route-level coverage comes from OpenBeta only, and its alpine climbs are almost all in the United States and Canada.",
            "A route publishes only under a published objective. When the unit correction moved a United States objective into research, its routes moved with it: 1,331 of 1,611 routes publish.",
            "The Himalayan Database is not ingested: its licence forbids distributing any part of its data. It stays a manual reference.",
            "Camptocamp.org and the American Alpine Journal are not ingested: bulk extraction needs permission. They are link targets only.",
            "OSM glacier, ridge and climbing evidence is deferred: a second world extract pass would compete with a running climbing harvest.",
            "English Wikipedia and Wikidata are one lineage, not two; only OpenBeta adds an independent lineage.",
            "Environment evidence can come from a classified alpine range (scripts/alpine/alpine-ranges.json). The list is short and matched on the Wikidata range name, so a sub-range that is not in it gets no range points.",
            "A summit with no route, no glacier within 5 km and no alpine-range match stays a research candidate, however well known it is: K2 (score 68) and Aconcagua (no first-ascent statement in Wikidata, score 57) are not published.",
            "Heights are metres. A value above 8,848.86 is read as feet in the bulk pass, and every object near the gate is re-read with the unit its Wikidata statement states. A value with no stated unit keeps the source number, is marked (bound), and is not published.",
            "Region is resolved from Natural Earth admin-1 for published rows only; an empty region means the lookup found no unit.",
            "Existence is not access: no row makes a claim about permission, closure or conditions.",
        ],
    }
    write_json(os.path.join(OUT_DIR, "meta.json"), meta)
    write_json(
        os.path.join(OUT_DIR, "catalog.json"),
        {
            "generated": generated,
            "count": len(objectives),
            "routeCount": meta["routesPublished"],
            "note": "Sharded by the first character of the objective slug. Route shards follow the same key.",
            "shards": objective_shards,
            "routeShards": route_shards,
        },
    )
    write_json(
        os.path.join(REPORTS, "coverage.json"),
        {
            "generated": generated,
            "candidates": meta["candidates"],
            "published": meta["published"],
            "tiers": meta["tiers"],
            "verification": meta["verification"],
            "routes": {
                "discovered": meta["routesDiscovered"],
                "published": meta["routesPublished"],
                "unattached": meta["routesUnattached"],
            },
            "exclusionReasons": meta["exclusionReasons"],
            "gaps": meta["gaps"],
        },
    )
    return meta


def write_reports(connection: sqlite3.Connection, meta: dict) -> dict:
    ensure_dirs(REPORTS)
    generated = meta["generated"]
    rows = connection.execute("SELECT * FROM alpine_objectives").fetchall()

    def compact(row, reason=None):
        evidence = json.loads(row["evidence_json"] or "{}")
        return {
            "id": row["id"],
            "qid": row["qid"],
            "name": row["name"],
            "country": row["country"] or "",
            "range": row["range"] or "",
            "elevation": row["elevation_m"],
            "prominence": row["prominence_m"],
            "score": row["score"],
            "tier": row["tier"],
            "verification": row["verification"],
            "publication": row["publication"],
            "reason": reason or row["excluded_reason"] or "",
            "glacierM": evidence.get("glacier_m"),
            "routes": evidence.get("routes", 0),
            "firstAscent": bool(row["first_ascent_date"] or row["first_ascent_person"]),
            "wikipedia": bool(row["wikipedia"]),
        }

    excluded = [
        compact(row, row["excluded_reason"])
        for row in rows
        if row["excluded_reason"]
        and (
            row["excluded_reason"] != "no-evidence"
            or row["wikipedia"]
            or row["prominence_m"]
            or row["elevation_m"]
        )
    ]
    excluded.sort(key=lambda item: (-(item["score"] or 0), item["name"]))
    write_json(
        os.path.join(REPORTS, "excluded.json"),
        {
            "generated": generated,
            "note": "Excluded candidates that carry at least one signal, plus reason counts for all. Capped at 5,000 rows.",
            "counts": meta["exclusionReasons"],
            "total": meta["excluded"],
            "items": excluded[:5000],
        },
    )

    unconfirmed = [
        compact(row) for row in rows if row["publication"] == "unconfirmed"
    ]
    unconfirmed.sort(key=lambda item: -(item["score"] or 0))
    write_json(
        os.path.join(REPORTS, "unconfirmed.json"),
        {
            "generated": generated,
            "note": "Kept in the store and counted, never published. Capped at 5,000 rows.",
            "total": len(unconfirmed),
            "items": unconfirmed[:5000],
        },
    )

    match_rows = [
        dict(row)
        for row in connection.execute(
            "SELECT * FROM match_candidates ORDER BY score DESC LIMIT 5000"
        )
    ]
    write_json(
        os.path.join(REPORTS, "dedupe.json"),
        {
            "generated": generated,
            "note": "A pair is merged only at the same name within 150 m. Closer pairs are review only.",
            "decisions": dict(Counter(row["decision"] for row in match_rows)),
            "items": match_rows,
        },
    )

    distribution = Counter(_band(row["score"]) for row in rows)
    reasons = Counter(row["excluded_reason"] for row in rows if row["excluded_reason"])
    lines = [
        "# Alpine qualification",
        "",
        f"Generated {generated} by `npm run alpine:build`.",
        "",
        "Every candidate is scored out of 100: environment 25, technical character 30,",
        "documented objective 20, source credibility 15, independent objective 10.",
        "A hard exclusion overrides the score.",
        "",
        "## Score distribution (all candidates)",
        "",
        "| Band | Candidates |",
        "| --- | ---: |",
    ]
    for band in ("80-100", "70-79", "50-69", "below 50"):
        lines.append(f"| {band} | {distribution.get(band, 0):,} |")
    lines += [
        "",
        "## Publication",
        "",
        f"- Candidates: **{meta['candidates']:,}**",
        f"- Published (verified or corroborated, score 70 or more): **{meta['published']:,}**",
        f"- Tier 1: {meta['tiers'].get('1', 0):,}; Tier 2: {meta['tiers'].get('2', 0):,}; "
        f"Tier 3: {meta['tiers'].get('3', 0):,}",
        "",
        "## Hard exclusions",
        "",
        "| Reason | Candidates |",
        "| --- | ---: |",
    ]
    for reason, count in reasons.most_common():
        lines.append(f"| {reason} | {count:,} |")
    lines += [
        "",
        "## Gates",
        "",
        "- 80-100: strong alpine qualification.",
        "- 70-79: qualifies, subject to evidence review; published only when verified or corroborated.",
        "- 50-69: research candidate. Never published.",
        "- Below 50: excluded.",
        "",
        "No criterion is read from elevation or reputation alone.",
        "",
    ]
    with open(os.path.join(REPORTS, "qualification.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))

    _write_coverage(connection, meta)
    _write_verification(meta)
    _write_sources(meta)
    return {"excluded": len(excluded), "unconfirmed": len(unconfirmed)}


def _write_coverage(connection: sqlite3.Connection, meta: dict) -> None:
    rows = connection.execute(
        "SELECT country, range, tier, count(*) c FROM alpine_objectives "
        "WHERE publication = 'published' GROUP BY country, range, tier"
    ).fetchall()
    by_country = Counter()
    by_country_tier: dict[str, Counter] = defaultdict(Counter)
    by_range = Counter()
    for row in rows:
        country = row["country"] or "unknown"
        by_country[country] += row["c"]
        by_country_tier[country][row["tier"]] += row["c"]
        if row["range"]:
            by_range[row["range"]] += row["c"]

    with_route = _scalar(
        connection, "SELECT count(DISTINCT objective_id) FROM alpine_routes WHERE publication='published'"
    )
    with_zero = _scalar(
        connection,
        "SELECT count(*) FROM alpine_objectives o WHERE o.publication='published' "
        "AND NOT EXISTS (SELECT 1 FROM alpine_routes r WHERE r.objective_id = o.id)",
    )
    with_one = _scalar(
        connection,
        "SELECT count(*) FROM (SELECT objective_id, count(*) c FROM alpine_routes "
        "WHERE publication='published' GROUP BY objective_id HAVING c = 1)",
    )
    with_many = _scalar(
        connection,
        "SELECT count(*) FROM (SELECT objective_id, count(*) c FROM alpine_routes "
        "WHERE publication='published' GROUP BY objective_id HAVING c > 1)",
    )

    lines = [
        "# Alpine coverage",
        "",
        f"Generated {meta['generated']} by `npm run alpine:build`.",
        "",
        f"- Published objectives: **{meta['published']:,}**",
        f"- Published routes: **{meta['routesPublished']:,}** of {meta['routesDiscovered']:,} discovered",
        f"- Objectives with at least one route: {with_route:,}",
        f"- Objectives with a normal route only: {with_one:,}",
        f"- Objectives with more than one route: {with_many:,}",
        f"- Objectives with no route record: {with_zero:,}",
        "",
        "## Published objectives by country",
        "",
        "| Country | Total | Tier 1 | Tier 2 | Tier 3 |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]
    for country, total in by_country.most_common():
        tiers = by_country_tier[country]
        lines.append(
            f"| {country} | {total:,} | {tiers.get('1', 0):,} | {tiers.get('2', 0):,} | {tiers.get('3', 0):,} |"
        )
    lines += [
        "",
        "## Published objectives by mountain range",
        "",
        "| Range | Objectives |",
        "| --- | ---: |",
    ]
    for name, total in by_range.most_common(60):
        lines.append(f"| {name} | {total:,} |")
    lines += ["", "## Gaps", ""]
    lines += [f"- {gap}" for gap in meta["gaps"]]
    lines.append("")
    with open(os.path.join(REPORTS, "coverage.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def _write_verification(meta: dict) -> None:
    lines = [
        "# Alpine verification",
        "",
        f"Generated {meta['generated']} by `npm run alpine:build`.",
        "",
        "| State | Objectives |",
        "| --- | ---: |",
        f"| verified | {meta['verification']['verified']:,} |",
        f"| corroborated | {meta['verification']['corroborated']:,} |",
        f"| unconfirmed | {meta['verification']['unconfirmed']:,} |",
        f"| rejected | {meta['verification']['rejected']:,} |",
        "",
        "## Rules",
        "",
        "- `verified`: name, coordinate, country, environment evidence and technical evidence,",
        "  plus either two independent lineages or an article, a first ascent and glaciated terrain.",
        "- `corroborated`: the same basics, one lineage and a corroborating detail.",
        "- `unconfirmed`: anything else. Kept and counted, never published.",
        "- `rejected`: a hard exclusion applies.",
        "",
        "Wikipedia and Wikidata are one lineage. OpenBeta is the second. Many sites that repeat",
        "the same original listing are not independent corroboration.",
        "",
        "## Lineages used",
        "",
        "| Source | Licence | Version |",
        "| --- | --- | --- |",
    ]
    for source in meta["sources"]:
        lines.append(f"| {source['id']} | {source['licence']} | {source['version']} |")
    lines += [
        "",
        "Sources deliberately not ingested:",
        "",
        "- **Himalayan Database** — its licence forbids copying or distributing any part of the data.",
        "- **Camptocamp.org** — substantial extraction needs prior written permission.",
        "- **American Alpine Journal / AAC** — copyrighted; article links only.",
        "- **Mountain Project, theCrag, 27 Crags, Peakbagger** — no authorized bulk access.",
        "",
    ]
    with open(os.path.join(REPORTS, "verification.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def _write_sources(meta: dict) -> None:
    lines = [
        "# Alpine source registry",
        "",
        f"Generated {meta['generated']}.",
        "",
        "| Source | Licence | Terms | Endpoint |",
        "| --- | --- | --- | --- |",
    ]
    for row in meta["sources"]:
        lines.append(
            f"| {row['id']} | {row['licence']} | {row['terms']} | {row['endpoint']} |"
        )
    lines += [
        "",
        "## Not ingested",
        "",
        "| Source | Reason |",
        "| --- | --- |",
        "| Himalayan Database | Licence forbids copying or distributing any part of the data. Manual reference only. |",
        "| Camptocamp.org | Substantial extraction for reuse needs prior authorization. Link target only. |",
        "| American Alpine Club / AAJ | Copyrighted articles. Link target only. |",
        "| Mountain Project | No authorized bulk access. A Mountain Project id is stored only when OpenBeta publishes one. |",
        "",
    ]
    with open(os.path.join(REPORTS, "sources.md"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))

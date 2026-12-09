#!/usr/bin/env python3
"""Verification states, the publication gate and the country coverage table.

Only `verified` and `corroborated` rows reach `src/data/ferrata/`. Everything
else stays in the working store and is counted in the report, because a record
that fails a check is a record to investigate, not a record to delete.

Existence verification is not access verification. A published row says the
route exists and where it is; it says nothing about whether it is open, legal to
visit, or reachable.
"""

from __future__ import annotations

import json
import sqlite3
from collections import Counter, defaultdict

from .common import MEDIUM_BASIS, STRONG_BASIS, coord_ok, now

PUBLISHED = {"verified", "corroborated"}
STATE_ORDER = ("verified", "corroborated", "unconfirmed")


def _connect(path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    return connection


def verify(connection: sqlite3.Connection) -> dict:
    routes = [dict(row) for row in connection.execute("SELECT * FROM canonical_routes")]
    sources = defaultdict(list)
    for row in connection.execute("SELECT * FROM entity_sources"):
        sources[row["route_id"]].append(dict(row))
    links = Counter()
    for row in connection.execute("SELECT route_id FROM external_links"):
        links[row["route_id"]] += 1

    checked_at = now()
    counts = Counter()
    reasons_by_state = defaultdict(Counter)
    per_country = defaultdict(
        lambda: {
            "discovered": 0,
            "published": 0,
            "verified": 0,
            "corroborated": 0,
            "sources": set(),
        }
    )

    for route in routes:
        evidence = []
        try:
            evidence = [str(item) for item in json.loads(route["evidence_json"] or "[]")]
        except ValueError:
            evidence = []
        has_evidence = any(
            basis in STRONG_BASIS or basis in MEDIUM_BASIS for basis in evidence
        )
        name = (route["name"] or "").strip()
        name_ok = len(name) >= 2 and not name.isdigit()
        position_ok = coord_ok(route["lat"], route["lon"])
        country_ok = bool((route["country"] or "").strip())
        lineages = {row["source_id"] for row in sources.get(route["id"], [])}
        two_lineages = len(lineages) >= 2
        multi_member = int(route["member_count"] or 0) >= 2
        detail = any(
            [
                route["grade_raw"],
                route["length_m"],
                route["equipped_length_m"],
                route["duration_min"],
                route["approach_min"],
                route["description"],
                route["operator"],
                links.get(route["id"], 0) > 0,
                multi_member,
            ]
        )

        usable = name_ok and position_ok and has_evidence
        if usable and country_ok and (two_lineages or multi_member):
            state = "verified"
        elif usable and country_ok and detail:
            state = "corroborated"
        else:
            state = "unconfirmed"

        score = 0.0
        score += 0.30 if position_ok else 0.0
        score += 0.20 if name_ok else 0.0
        score += 0.20 if has_evidence else 0.0
        score += 0.15 if country_ok else 0.0
        score += 0.10 if detail else 0.0
        score += 0.05 if two_lineages else 0.0

        counts[state] += 1
        if state != "verified":
            if not name_ok:
                reasons_by_state[state]["no usable name"] += 1
            if not position_ok:
                reasons_by_state[state]["no valid coordinate"] += 1
            if not country_ok:
                reasons_by_state[state]["no country"] += 1
            if not has_evidence:
                reasons_by_state[state]["no ferrata evidence"] += 1
            if usable and country_ok and not detail:
                reasons_by_state[state]["no corroborating detail"] += 1

        checks = {
            "name": name_ok,
            "coordinate": position_ok,
            "country": country_ok,
            "ferrataEvidence": has_evidence,
            "independentLineages": len(lineages),
            "multiMemberRoute": multi_member,
            "corroboratingDetail": bool(detail),
        }
        connection.execute(
            "INSERT INTO verification_events VALUES (?,?,?,?,?,?)",
            (
                route["id"],
                checked_at,
                state,
                round(score, 4),
                json.dumps(checks, ensure_ascii=False),
                json.dumps({"evidence": evidence, "sources": sorted(lineages)}, ensure_ascii=False),
            ),
        )
        connection.execute(
            "UPDATE canonical_routes SET publication = ?, verification_score = ?, updated_at = ? WHERE id = ?",
            (state, round(score, 4), checked_at, route["id"]),
        )

        country = (route["country"] or "").strip()
        if country:
            row = per_country[country]
            row["discovered"] += 1
            row["sources"].update(lineages)
            if state in PUBLISHED:
                row["published"] += 1
                row[state] += 1

    connection.execute("DELETE FROM country_coverage")
    for country, row in sorted(per_country.items()):
        connection.execute(
            "INSERT INTO country_coverage (country, discovered, published, verified, corroborated, sources_json) VALUES (?,?,?,?,?,?)",
            (
                country,
                row["discovered"],
                row["published"],
                row["verified"],
                row["corroborated"],
                json.dumps(sorted(row["sources"]), ensure_ascii=False),
            ),
        )
    connection.commit()

    return {
        "checkedAt": checked_at,
        "counts": dict(counts),
        "reasons": {state: dict(counter) for state, counter in reasons_by_state.items()},
        "countries": len(per_country),
    }

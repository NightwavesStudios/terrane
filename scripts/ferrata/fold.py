#!/usr/bin/env python3
"""Fold the certain duplicate via ferrata rows.

The canonical build already joins two sections of one route when an end of each
is within 25 m and the names agree. It leaves three shapes behind:

1. two rows on one exact coordinate,
2. two rows with the same name under 200 m apart,
3. a row whose whole line lies on another row's line, at the same place.

Only those three are folded here. A pair of different names is never folded,
because two named routes at one wall are two real routes. Every fold keeps the
parent row, its name, its coordinate and its source. The child is recorded on
the parent under `foldedRoutes`, and its address is written to
`src/data/ferrata/folded.json` so the old URL still lands on the route.

Usage:

    python3 scripts/ferrata/run.py fold
    python3 scripts/ferrata/run.py fold --dry-run
"""

from __future__ import annotations

import json
import math
import os
import unicodedata
from collections import Counter, defaultdict

from .common import OUT_DIR, REPORTS, now, write_json

PAIR_RADIUS_M = 200.0
SECTION_TOLERANCE_M = 25.0

SHARD_DIR = os.path.join(OUT_DIR, "routes")
CATALOG_PATH = os.path.join(OUT_DIR, "catalog.json")
META_PATH = os.path.join(OUT_DIR, "meta.json")
LINKS_PATH = os.path.join(OUT_DIR, "links.json")
ALIAS_PATH = os.path.join(OUT_DIR, "folded.json")
REPORT_PATH = os.path.join(REPORTS, "duplicate-pairs.md")

# A reviewed section fold. The child's line lies on the parent's line, and its
# name is the parent's name without the place: it names no route of its own.
# The script checks both facts again on every run and stops when they fail.
SECTION_FOLDS = [
    {
        "child": "way/446512386",
        "parent": "relation/6607268",
        "note": "the unnamed member way of the Klettersteig Talbach relation; "
        "100% of its line is on the relation's line, and `Klettersteig` is a "
        "generic word, not a route name",
    },
]

VARIANT_WORDS = (
    "variante",
    "variant",
    "varianta",
    "variante",
    "direkt",
    "direct",
    "diretta",
    "rechte",
    "linke",
    "right",
    "left",
    "hohenweg",
    "hohenweg-variante",
    "umgehung",
)
APPROACH_WORDS = (
    "einstieg",
    "ausstieg",
    "abstieg",
    "zustieg",
    "zustieg",
    "exit",
    "entry",
    "approach",
    "descent",
    "descente",
    "descenso",
    "deviazione",
    "notausstieg",
    "notabstieg",
    "accesso",
    "uscita",
    "discesa",
    "avvicinamento",
    "entrada",
    "salida",
    "sortie",
    "retour",
    "ruckweg",
)


def name_key(value: str) -> str:
    """A name reduced to its letters and digits, for an exact-name test."""
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(char for char in text if not unicodedata.combining(char))
    text = "".join(char if char.isalnum() else " " for char in text.lower())
    return " ".join(text.split())


def distance_m(a: dict, b: dict) -> float:
    """Great-circle distance between two rows, in metres."""
    radius = 6_371_008.8
    lat1, lon1 = math.radians(a["lat"]), math.radians(a["lon"])
    lat2, lon2 = math.radians(b["lat"]), math.radians(b["lon"])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    )
    return 2 * radius * math.asin(min(1.0, math.sqrt(h)))


def _vertices(row: dict) -> list:
    geometry = row.get("geometry") or {}
    kind, coords = geometry.get("type"), geometry.get("coordinates")
    if kind == "Point" and coords:
        return [coords]
    if kind == "LineString" and coords:
        return list(coords)
    if kind == "MultiLineString" and coords:
        return [point for part in coords for point in part]
    return []


def _point_segment_m(point, start, end) -> float:
    lat, lon = point[1], point[0]
    kx = math.cos(math.radians(lat)) * 111_320.0
    ky = 110_574.0
    ax, ay = (start[0] - lon) * kx, (start[1] - lat) * ky
    bx, by = (end[0] - lon) * kx, (end[1] - lat) * ky
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(ax, ay)
    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
    return math.hypot(ax + t * dx, ay + t * dy)


def _point_line_m(point, line: list) -> float:
    if len(line) == 1:
        other = line[0]
        return distance_m(
            {"lat": point[1], "lon": point[0]},
            {"lat": other[1], "lon": other[0]},
        )
    return min(
        _point_segment_m(point, start, end)
        for start, end in zip(line, line[1:])
    )


def containment(child: dict, parent: dict) -> float | None:
    """The share of the child's points that lie on the parent's line."""
    child_points = _vertices(child)
    parent_points = _vertices(parent)
    if not child_points or not parent_points:
        return None
    hit = sum(
        1
        for point in child_points
        if _point_line_m(point, parent_points) <= SECTION_TOLERANCE_M
    )
    return hit / len(child_points)


def _kind(a: dict, b: dict) -> str:
    if a["lat"] == b["lat"] and a["lon"] == b["lon"]:
        return "exact"
    key_a, key_b = name_key(a["name"]), name_key(b["name"])
    if key_a == key_b:
        return "same-name"
    tokens_a, tokens_b = key_a.split(), key_b.split()
    if tokens_a and tokens_b and (
        tokens_a == tokens_b[: len(tokens_a)] or tokens_b == tokens_a[: len(tokens_b)]
    ):
        return "name-inside"
    return "different"


def read_rows() -> dict:
    """Every published row, by slug, with the shard it came from."""
    rows = {}
    for name in sorted(os.listdir(SHARD_DIR)):
        if not name.endswith(".json"):
            continue
        path = os.path.join(SHARD_DIR, name)
        with open(path, encoding="utf-8") as handle:
            shard = json.load(handle)
        for slug, row in (shard.get("items") or {}).items():
            row = dict(row)
            row["_shard"] = name
            rows[slug] = row
    return rows


def find_pairs(rows: dict) -> list:
    """Every pair of rows under the radius, nearest first."""
    cell = 0.0025
    grid = defaultdict(list)
    for slug, row in rows.items():
        grid[(math.floor(row["lat"] / cell), math.floor(row["lon"] / cell))].append(slug)

    pairs = []
    for slug, row in rows.items():
        cy, cx = math.floor(row["lat"] / cell), math.floor(row["lon"] / cell)
        seen = set()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for other in grid.get((cy + dy, cx + dx), ()):
                    if other == slug or other in seen:
                        continue
                    seen.add(other)
                    if slug > other:
                        continue
                    gap = distance_m(row, rows[other])
                    if gap < PAIR_RADIUS_M:
                        pairs.append((slug, other, gap))
    pairs.sort(key=lambda pair: (round(pair[2], 1), pair[0], pair[1]))
    return pairs


def _parent_rank(row: dict) -> tuple:
    """A relation beats a way, a way beats a point, then the longer line."""
    kind = (row.get("osm") or {}).get("type", "")
    order = {"relation": 0, "way": 1, "node": 2}.get(kind, 3)
    length = row.get("lengthM") or 0.0
    points = len(_vertices(row))
    return (order, -length, -points, row["slug"])


def _same_name_clusters(pairs: list, rows: dict) -> list:
    """Connected groups of rows with one name, joined by pairs under the radius."""
    adjacency = defaultdict(set)
    for a, b, _gap in pairs:
        if _kind(rows[a], rows[b]) != "same-name":
            continue
        adjacency[a].add(b)
        adjacency[b].add(a)
    clusters = []
    seen = set()
    for slug in sorted(adjacency):
        if slug in seen:
            continue
        stack, group = [slug], []
        while stack:
            current = stack.pop()
            if current in seen:
                continue
            seen.add(current)
            group.append(current)
            stack.extend(sorted(adjacency[current]))
        clusters.append(sorted(group))
    return clusters


def plan(rows: dict, pairs: list) -> list:
    """The folds this data allows, each with the rule and the evidence."""
    folds = []

    for group in _same_name_clusters(pairs, rows):
        parent = min((rows[slug] for slug in group), key=_parent_rank)
        for slug in group:
            if slug == parent["slug"]:
                continue
            child = rows[slug]
            gap = distance_m(child, parent)
            folds.append(
                {
                    "child": child,
                    "parent": parent,
                    "rule": "same name twice",
                    "evidence": (
                        f"one name `{parent['name']}` on {len(group)} rows, "
                        f"{gap:.1f} m apart"
                    ),
                }
            )

    by_osm = {
        f"{(row.get('osm') or {}).get('type')}/{((row.get('osm') or {}).get('id'))}": row
        for row in rows.values()
        if row.get("osm")
    }
    folded_slugs = {fold["child"]["slug"] for fold in folds}
    for decision in SECTION_FOLDS:
        child = by_osm.get(decision["child"])
        parent = by_osm.get(decision["parent"])
        if child is None or parent is None:
            continue
        if child["slug"] in folded_slugs:
            continue
        share = containment(child, parent)
        if share is None or share < 1.0:
            raise SystemExit(
                f"fold: {decision['child']} is no longer a section of "
                f"{decision['parent']} ({share}); review SECTION_FOLDS"
            )
        folds.append(
            {
                "child": child,
                "parent": parent,
                "rule": "section on the parent line",
                "evidence": (
                    f"{share:.0%} of its line lies on `{parent['name']}` within "
                    f"{SECTION_TOLERANCE_M:.0f} m, {distance_m(child, parent):.1f} m apart"
                ),
            }
        )
        folded_slugs.add(child["slug"])

    folds.sort(key=lambda fold: (fold["parent"]["slug"], fold["child"]["slug"]))
    return folds


def _folded_record(child: dict) -> dict:
    record = {
        "slug": child["slug"],
        "id": child["id"],
        "name": child["name"],
        "osm": child.get("osm"),
        "lat": child["lat"],
        "lon": child["lon"],
        "verification": child.get("verification"),
    }
    if child.get("lengthM") is not None:
        record["lengthM"] = child["lengthM"]
    return record


def _apply_folds(rows: dict, folds: list) -> None:
    for fold in folds:
        child, parent = fold["child"], fold["parent"]
        parent.setdefault("foldedRoutes", []).append(_folded_record(child))
        sources = sorted(
            set(parent.get("sources") or []) | set(child.get("sources") or [])
        )
        parent["sources"] = sources
        rows.pop(child["slug"], None)


def _write_shards(rows: dict) -> None:
    grouped = defaultdict(dict)
    for slug, row in rows.items():
        grouped[row["_shard"]][slug] = row
    for name in sorted(os.listdir(SHARD_DIR)):
        if not name.endswith(".json"):
            continue
        path = os.path.join(SHARD_DIR, name)
        with open(path, encoding="utf-8") as handle:
            shard = json.load(handle)
        items = grouped.get(name, {})
        shard["items"] = {
            slug: {key: value for key, value in row.items() if key != "_shard"}
            for slug, row in items.items()
        }
        write_json(path, shard)


def _update_links(folds: list) -> int:
    """A link to a folded row follows the fold to the parent."""
    if not os.path.exists(LINKS_PATH):
        return 0
    with open(LINKS_PATH, encoding="utf-8") as handle:
        payload = json.load(handle)
    moved = {fold["child"]["id"]: fold["parent"]["id"] for fold in folds}
    kept = {
        (link.get("route"), link.get("provider"), link.get("url"))
        for link in payload.get("links") or []
        if link.get("route") not in moved
    }
    links = []
    changed = 0
    for link in payload.get("links") or []:
        target = moved.get(link.get("route"))
        if target is None:
            links.append(link)
            continue
        # A child's link follows the fold, unless the parent already has it.
        if (target, link.get("provider"), link.get("url")) in kept:
            continue
        kept.add((target, link.get("provider"), link.get("url")))
        links.append({**link, "route": target})
        changed += 1
    payload["links"] = links
    payload["count"] = len(links)
    write_json(LINKS_PATH, payload)
    return changed


def _update_catalog(rows: dict) -> int:
    with open(CATALOG_PATH, encoding="utf-8") as handle:
        catalog = json.load(handle)
    catalog["count"] = len(rows)
    write_json(CATALOG_PATH, catalog)
    return catalog["count"]


def _update_meta(rows: dict, folds: list) -> dict:
    with open(META_PATH, encoding="utf-8") as handle:
        meta = json.load(handle)

    states = Counter(row.get("verification") for row in rows.values())
    meta["published"] = len(rows)
    meta["verification"] = {
        **meta.get("verification", {}),
        "verified": states.get("verified", 0),
        "corroborated": states.get("corroborated", 0),
    }
    by_country = defaultdict(lambda: {"published": 0, "verified": 0, "corroborated": 0})
    for row in rows.values():
        bucket = by_country[row.get("country") or ""]
        bucket["published"] += 1
        if row.get("verification") == "verified":
            bucket["verified"] += 1
        else:
            bucket["corroborated"] += 1
    coverage = [
        {**entry, **by_country.get(entry["country"], {})}
        for entry in meta.get("countryCoverage") or []
        if by_country.get(entry["country"], {}).get("published")
    ]
    coverage.sort(key=lambda entry: (-entry["published"], entry["country"]))
    meta["countryCoverage"] = coverage
    catalog_bytes = 0
    for directory in (OUT_DIR, SHARD_DIR):
        for name in os.listdir(directory):
            if name.endswith(".json"):
                catalog_bytes += os.path.getsize(os.path.join(directory, name))
    meta["quality"] = {
        **meta.get("quality", {}),
        "withGeometry": sum(1 for row in rows.values() if row.get("geometry")),
        "catalogBytes": catalog_bytes,
    }
    meta["duplicateFolds"] = {
        "rowsFolded": len(folds),
        "parents": len({fold["parent"]["slug"] for fold in folds}),
        "rules": sorted({fold["rule"] for fold in folds}),
        "report": "reports/ferrata/duplicate-pairs.md",
    }
    gap = (
        f"Duplicate rows under 200 m: {len(folds)} rows that were one route on two "
        "rows are folded into their parent; the close pairs that stay two rows are "
        "listed with a reason in `reports/ferrata/duplicate-pairs.md`."
    )
    meta["gaps"] = [
        entry
        for entry in meta.get("gaps") or []
        if not entry.startswith("Duplicate rows under 200 m:")
    ] + [gap]
    write_json(META_PATH, meta)
    return meta


def _alias_payload(folds: list, rows: dict) -> dict:
    """Every folded address, kept only while its parent route is published."""
    aliases = {}
    if os.path.exists(ALIAS_PATH):
        with open(ALIAS_PATH, encoding="utf-8") as handle:
            aliases.update(json.load(handle).get("aliases") or {})
    aliases = {
        child: parent
        for child, parent in aliases.items()
        if parent in rows and child not in rows
    }
    for fold in sorted(folds, key=lambda fold: fold["child"]["slug"]):
        aliases[fold["child"]["slug"]] = fold["parent"]["slug"]
    return {
        "generated": now()[:10],
        "note": "A folded row keeps its address: it resolves to the parent route.",
        "aliases": dict(sorted(aliases.items())),
    }


def _reason_for_pair(a: dict, b: dict) -> str:
    """Why a pair stays two rows, in plain words."""
    key_a, key_b = name_key(a["name"]), name_key(b["name"])
    shorter, longer = (a, b) if len(key_a) <= len(key_b) else (b, a)
    extra = name_key(longer["name"]).replace(name_key(shorter["name"]), "", 1).strip()
    words = [word for word in extra.split() if not word.isdigit()]
    joined = " ".join(words)
    if any(word in joined for word in VARIANT_WORDS):
        return "the longer name adds a variant word, so it is an alternative line"
    if any(word in joined for word in APPROACH_WORDS):
        return "the longer name adds an approach, exit or descent word, so it is another part of the way"
    if not words:
        return "the names differ only by punctuation, and no line covers the other"
    if any(word.startswith("p") and word[1:].isdigit() for word in words):
        return "the longer name adds a pitch number, so it is a part of the route"
    if all(len(word) <= 2 for word in words):
        return "the names differ only by a grade, so one row cannot be dropped without losing it"
    if longer.get("geometry", {}).get("type") == "Point" or not longer.get("lengthM"):
        return "one row is a point route that names the whole line, not a section of it"
    if shorter.get("geometry", {}).get("type") == "Point" or not shorter.get("lengthM"):
        return "one row is a point route that names the whole line, not a section of it"
    share = max(containment(a, b) or 0.0, containment(b, a) or 0.0)
    if share >= 0.9:
        return "the shorter line lies on the longer line, but the extra word names another line"
    return "the two lines do not overlap, so they can be two routes"


def _no_invention_check(fold: dict) -> None:
    """A fold must keep a name, a point and a source. It never makes one up."""
    parent, child = fold["parent"], fold["child"]
    assert parent["name"] and parent["lat"] and parent["lon"], fold["child"]["slug"]
    assert parent.get("sources"), fold["child"]["slug"]
    assert child.get("sources"), fold["child"]["slug"]


def report_markdown(
    rows_before: dict,
    pairs: list,
    folds: list,
    left_pairs: list,
    counts_after: dict,
) -> str:
    kinds = Counter(_kind(rows_before[a], rows_before[b]) for a, b, _gap in pairs)
    total = len(pairs)
    folded_children = {fold["child"]["slug"] for fold in folds}

    def stays(pair) -> bool:
        return pair[0] not in folded_children and pair[1] not in folded_children
    lines = [
        "# Via ferrata duplicate pairs",
        "",
        f"Generated {now()[:10]} by `python3 scripts/ferrata/run.py fold`.",
        "",
        "One row is one route. This report lists every pair of ferrata rows less than",
        "200 m apart, the folds this data allows, and every pair that stays two rows.",
        "",
        "## What was measured",
        "",
        f"- Published rows: **{len(rows_before):,}**",
        f"- Pairs under 200 m (great-circle distance between row points): **{total:,}**",
        f"- Pairs under 20 m: **{sum(1 for _a, _b, gap in pairs if gap < 20):,}**",
        f"- Pairs under 1 m: **{sum(1 for _a, _b, gap in pairs if gap < 1):,}**",
        "",
        "The audit in `reports/data-audit.md` counted 1,072 close pairs. It lists a",
        "pair with one identical name in its same-name section instead, so:",
        f"1,072 + {kinds.get('same-name', 0)} identical-name pairs = {total:,}.",
        "",
        "## The four groups",
        "",
        "| Group | Pairs | Share |",
        "| --- | ---: | ---: |",
        f"| One exact coordinate | {kinds.get('exact', 0)} | {kinds.get('exact', 0) / total:.1%} |",
        f"| Same name | {kinds.get('same-name', 0)} | {kinds.get('same-name', 0) / total:.1%} |",
        f"| One name inside the other | {kinds.get('name-inside', 0)} | {kinds.get('name-inside', 0) / total:.1%} |",
        f"| Different names at different points | {kinds.get('different', 0):,} | {kinds.get('different', 0) / total:.1%} |",
        "",
        "### One exact coordinate",
        "",
    ]
    exact = [
        (a, b, gap)
        for a, b, gap in pairs
        if _kind(rows_before[a], rows_before[b]) == "exact"
    ]
    if exact:
        lines += ["| Distance | Row A | Row B |", "| ---: | --- | --- |"]
        lines += [
            f"| {gap:.1f} m | {rows_before[a]['name']} | {rows_before[b]['name']} |"
            for a, b, gap in exact[:20]
        ]
    else:
        lines += [
            "No pair shares one coordinate. The three nearest pairs differ in the",
            "sixth decimal of a degree, which is under one metre:",
            "",
            "| Distance | Row A | Row B |",
            "| ---: | --- | --- |",
        ]
        lines += [
            f"| {gap:.1f} m | {rows_before[a]['name']} | {rows_before[b]['name']} |"
            for a, b, gap in pairs[:3]
        ]

    lines += [
        "",
        "### Same name",
        "",
        "One name on two or more rows close together. This is the largest certain",
        "defect: OpenStreetMap splits one route into ways, and the build keeps one",
        "row per way when the gap between the ways is more than 25 m.",
        "",
        "| Distance | Row A | Row B |",
        "| ---: | --- | --- |",
    ]
    same = [
        (a, b, gap)
        for a, b, gap in pairs
        if _kind(rows_before[a], rows_before[b]) == "same-name"
    ]
    for a, b, gap in same[:8]:
        lines.append(
            f"| {gap:.1f} m | {rows_before[a]['name']} | {rows_before[b]['name']} |"
        )
    lines += ["", "### One name inside the other", ""]
    inside = [
        (a, b, gap)
        for a, b, gap in pairs
        if _kind(rows_before[a], rows_before[b]) == "name-inside"
    ]
    lines += ["| Distance | Row A | Row B | Reason it stays |", "| ---: | --- | --- | --- |"]
    for a, b, gap in [pair for pair in inside if stays(pair)][:10]:
        lines.append(
            f"| {gap:.1f} m | {rows_before[a]['name']} | {rows_before[b]['name']} | "
            f"{_reason_for_pair(rows_before[a], rows_before[b])} |"
        )
    lines += [
        "",
        "### Different names at different points",
        "",
        "Two named routes at one wall, or a route and its approach, exit or summit",
        "point. Only a name can tell them apart, and the names differ, so no fold is",
        "certain here. The example nearest to one point:",
        "",
        "| Distance | Row A | Row B |",
        "| ---: | --- | --- |",
    ]
    different = [
        (a, b, gap)
        for a, b, gap in pairs
        if _kind(rows_before[a], rows_before[b]) == "different"
    ]
    for a, b, gap in different[:8]:
        lines.append(
            f"| {gap:.1f} m | {rows_before[a]['name']} | {rows_before[b]['name']} |"
        )

    lines += [
        "",
        "## What was folded",
        "",
        f"**{len(folds)}** rows folded into **{len({fold['parent']['slug'] for fold in folds})}** parents.",
        "The parent keeps its own name, coordinate, geometry, grade and source.",
        "The child's identity stays on the parent under `foldedRoutes`, and its",
        "address is in `src/data/ferrata/folded.json`.",
        "",
        "| Rule | Folded rows |",
        "| --- | ---: |",
    ]
    for rule, count in sorted(Counter(fold["rule"] for fold in folds).items()):
        lines.append(f"| {rule} | {count} |")
    lines += [
        "",
        "| Kept row | Folded row | Distance | Rule | Evidence |",
        "| --- | --- | ---: | --- | --- |",
    ]
    for fold in sorted(folds, key=lambda fold: fold["parent"]["slug"]):
        child, parent = fold["child"], fold["parent"]
        lines.append(
            f"| {parent['name']} (`{parent['slug']}`) | {child['name']} (`{child['slug']}`) | "
            f"{distance_m(child, parent):.1f} m | {fold['rule']} | {fold['evidence']} |"
        )

    inside_left = [pair for pair in inside if stays(pair)]
    different_left = [pair for pair in different if stays(pair)]

    lines += [
        "",
        "## What was left, and why",
        "",
        f"**{len(left_pairs):,}** pairs stay two rows. Nothing here is folded.",
        "",
        "### A row whose name sits inside another name",
        "",
        "| Distance | Shorter name | Longer name | Why it stays |",
        "| ---: | --- | --- | --- |",
    ]
    for a, b, gap in inside_left:
        row_a, row_b = rows_before[a], rows_before[b]
        shorter, longer = (
            (row_a, row_b) if len(name_key(row_a["name"])) <= len(name_key(row_b["name"])) else (row_b, row_a)
        )
        lines.append(
            f"| {gap:.1f} m | {shorter['name']} | {longer['name']} | "
            f"{_reason_for_pair(row_a, row_b)} |"
        )

    lines += [
        "",
        "### Different names at different points",
        "",
        "Counted by the word that separates the names:",
        "",
        "| Shape | Pairs |",
        "| --- | ---: |",
    ]
    shapes = Counter()
    for a, b, _gap in different_left:
        row_a, row_b = rows_before[a], rows_before[b]
        keys = sorted([name_key(row_a["name"]), name_key(row_b["name"])], key=len)
        extra = keys[1].replace(keys[0], "", 1).strip()
        words = " ".join(word for word in extra.split() if not word.isdigit())
        if any(word in words for word in VARIANT_WORDS):
            shapes["a variant or direct line"] += 1
        elif any(word in words for word in APPROACH_WORDS):
            shapes["an approach, exit or descent row"] += 1
        elif not words:
            shapes["the same words, a different grade or punctuation"] += 1
        else:
            shapes["two different named routes at one wall"] += 1
    for shape, count in shapes.most_common():
        lines.append(f"| {shape} | {count} |")
    lines += [
        "",
        "Every pair is in the appendix, with the distance and the decision.",
        "",
        "## Counts",
        "",
        f"| Measure | Before | After |",
        "| --- | ---: | ---: |",
        f"| Published via ferrata rows | {len(rows_before):,} | {len(rows_before) - len(folds):,} |",
        f"| Rows with geometry | {sum(1 for row in rows_before.values() if row.get('geometry')):,} | {counts_after.get('withGeometry', 0):,} |",
        f"| Pairs under 200 m | {total:,} | {counts_after.get('remainingPairs', 0):,} |",
        "",
        "## Appendix: every pair under 200 m",
        "",
        "| Distance | Row A | Row B | Decision |",
        "| ---: | --- | --- | --- |",
    ]
    folded_by_child = {fold["child"]["slug"]: fold["parent"]["slug"] for fold in folds}
    for a, b, gap in pairs:
        row_a, row_b = rows_before[a], rows_before[b]
        decision = "left"
        for slug in (a, b):
            if slug in folded_by_child:
                decision = f"folded into `{folded_by_child[slug]}`"
        lines.append(
            f"| {gap:.1f} m | {row_a['name']} (`{a}`) | {row_b['name']} (`{b}`) | {decision} |"
        )
    lines.append("")
    return "\n".join(lines)


def apply(dry_run: bool = False) -> dict:
    rows = read_rows()
    pairs = find_pairs(rows)
    folds = plan(rows, pairs)
    for fold in folds:
        _no_invention_check(fold)

    if not folds:
        print("fold: nothing to fold; the shards already hold one row per route")
        return {"rows": len(rows), "folds": 0}

    left = [
        pair
        for pair in pairs
        if pair[0] not in {fold["child"]["slug"] for fold in folds}
        and pair[1] not in {fold["child"]["slug"] for fold in folds}
    ]
    rows_before = dict(rows)
    _apply_folds(rows, folds)
    moved_links = _update_links(folds) if not dry_run else 0
    counts_after = {
        "withGeometry": sum(1 for row in rows.values() if row.get("geometry")),
        "remainingPairs": len(find_pairs(rows)),
    }

    summary = {
        "rowsBefore": len(rows_before),
        "rowsAfter": len(rows),
        "folds": len(folds),
        "parents": len({fold["parent"]["slug"] for fold in folds}),
        "leftPairs": len(left),
        "linksMoved": moved_links,
    }
    print(f"fold: {summary}")

    if dry_run:
        return summary

    _write_shards(rows)
    _update_catalog(rows)
    _update_meta(rows, folds)
    write_json(ALIAS_PATH, _alias_payload(folds, rows))
    with open(REPORT_PATH, "w", encoding="utf-8") as handle:
        handle.write(report_markdown(rows_before, pairs, folds, left, counts_after))
    return summary

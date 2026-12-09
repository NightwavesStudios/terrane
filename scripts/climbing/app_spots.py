#!/usr/bin/env python3
"""Emit the climbing catalogue source rows for the app's spot shards.

The app consumes one compact row per climbing place:

    [name, key, country, region, lat, lon, kind, parentKey, childBuckets,
     disciplines, null, null, null, openBetaUrl]

`scripts/climbing/apply-spots.mjs` runs the same admission and verification
audit over these rows that the OpenBeta sync used, then writes the shards.

This is the new source: the hierarchy store built from the OpenBeta area tree
and every Geofabrik extract. Only rows the export published are written here.
A row keeps its Mountain Project id when OpenBeta published one; otherwise it
keeps the OpenBeta area uuid, which is the exact page a reader can open. A row
with neither has no citable page, so the audit blocks it, as it did before.
"""

from __future__ import annotations

import glob
import json
import os
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from scripts.climbing.common import DB_PATH, OUT_DIR  # noqa: E402

ROWS_PATH = os.path.join(ROOT, ".cache", "climbing", "spot-rows.json")

PUBLISHED = ("verified", "corroborated")

# The app's style codes. The store's discipline names map onto them without
# inventing a count: an OpenBeta aggregate keeps its number, and a tag that
# states the style carries one evidence record.
CODE_OF = {
    "bouldering": "bouldering",
    "sport": "sport",
    "trad": "trad",
    "top_rope": "tr",
    "multi_pitch": "multipitch",
    "ice": "ice",
    "mixed": "mixed",
}
KIND_CODE = {"area": "a", "crag": "c", "boulder": "b"}


def is_published_place(row: dict) -> bool:
    """Drop a country node and a US state node, keep every other place.

    A country is identified by its kind, not by its depth. The old rule used
    `depth < 2` and so dropped real crags that OSM places directly under a
    country with no region (453 of them carry multi-pitch evidence). A US
    state is still depth 2 under `USA`; every other depth-2 row is a climbing
    place that happens to share a region name (`South Africa › Rocklands`).
    """
    if row["kind"] == "country":
        return False
    depth = row["depth"] or 0
    if depth < 1:
        return False
    if (row["country"] or "") == "USA" and depth == 2:
        return False
    return True


def _bucket(key: str) -> int:
    if key.isdigit():
        return int(key) % 32
    return int(key[2:10], 16) % 32


def main() -> None:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    entities = {
        row["id"]: dict(row)
        for row in connection.execute(
            "SELECT id, name, kind, lat, lon, country, region, parent_id, leaf,"
            " depth, publication, mp_id FROM canonical_entities WHERE publication IN (?,?)",
            PUBLISHED,
        )
    }
    uuid_by_entity = {
        row["entity_id"]: row["source_uid"]
        for row in connection.execute(
            "SELECT entity_id, source_uid FROM entity_sources WHERE source_id='openbeta'"
        )
    }
    # OpenStreetMap element pages are a real citation under ODbL. They rank
    # below a guidebook or area page, so a row that only has one is tier 2.
    osm_url_by_entity = {}
    for row in connection.execute(
        "SELECT entity_id, source_uid FROM entity_sources WHERE source_id='osm_climbing'"
    ):
        uid = str(row["source_uid"] or "")
        kind, _, osm_id = uid.partition("/")
        if kind in ("node", "way", "relation") and osm_id.isdigit():
            osm_url_by_entity[row["entity_id"]] = (
                f"https://www.openstreetmap.org/{kind}/{osm_id}"
            )

    disciplines: dict[str, list] = {}
    for row in connection.execute(
        "SELECT entity_id, discipline, evidence_count, basis FROM entity_disciplines"
    ):
        code = CODE_OF.get(row["discipline"])
        if code is None:
            continue
        total = int(row["evidence_count"] or 0)
        if total <= 0:
            # An OSM tag states the style but no climb total. One evidence
            # record is what the source gives; the app labels it as recorded.
            if not str(row["basis"]).startswith("osm:"):
                continue
            total = 1
        disciplines.setdefault(row["entity_id"], {})[code] = max(
            total, disciplines.get(row["entity_id"], {}).get(code, 0)
        )

    keep = {
        entity_id: row
        for entity_id, row in entities.items()
        if is_published_place(row)
    }

    def key_of(entity_id: str) -> str:
        row = keep[entity_id]
        mp_id = (row["mp_id"] or "").strip()
        if mp_id.isdigit():
            return mp_id
        uuid = uuid_by_entity.get(entity_id) or entity_id
        return f"ob{uuid.replace('-', '')[:12]}"

    keys = {entity_id: key_of(entity_id) for entity_id in keep}

    children: dict[str, list[str]] = {}
    for entity_id, row in keep.items():
        parent = row["parent_id"]
        if parent in keep and keys[parent] and keys[entity_id]:
            children.setdefault(parent, []).append(entity_id)

    rows = []
    for entity_id, row in keep.items():
        key = keys[entity_id]
        parent_key = keys.get(row["parent_id"]) if row["parent_id"] in keep else None
        buckets = sorted({_bucket(keys[child]) for child in children.get(entity_id, [])})
        styles = sorted(
            [[code, total] for code, total in disciplines.get(entity_id, {}).items()],
            key=lambda pair: (-pair[1], pair[0]),
        )
        uuid = uuid_by_entity.get(entity_id)
        mp_id = (row["mp_id"] or "").strip()
        if uuid:
            source_url, source_tier = f"https://openbeta.io/area/{uuid}", 1
        elif mp_id.isdigit():
            source_url, source_tier = (
                f"https://www.mountainproject.com/area/{mp_id}",
                1,
            )
        elif entity_id in osm_url_by_entity:
            source_url, source_tier = osm_url_by_entity[entity_id], 2
        else:
            source_url, source_tier = None, None
        rows.append(
            [
                row["name"],
                key,
                row["country"] or "Unknown",
                row["region"] or "",
                round(row["lat"], 5) if row["lat"] is not None else None,
                round(row["lon"], 5) if row["lon"] is not None else None,
                KIND_CODE.get(row["kind"], "a"),
                parent_key,
                buckets,
                styles,
                None,
                None,
                None,
                source_url,
                source_tier,
            ]
        )

    rows.sort(key=lambda row: row[1])
    os.makedirs(os.path.dirname(ROWS_PATH), exist_ok=True)
    with open(ROWS_PATH, "w", encoding="utf-8") as handle:
        json.dump(rows, handle, ensure_ascii=False)
        handle.write("\n")

    tier1 = sum(1 for row in rows if row[14] == 1)
    tier2 = sum(1 for row in rows if row[14] == 2)
    styled = sum(1 for row in rows if row[9])
    print(
        f"wrote {len(rows):,} spot rows ({tier1:,} tier 1, {tier2:,} tier 2 "
        f"OSM citations, {styled:,} with a style) to "
        f"{os.path.relpath(ROWS_PATH, ROOT)}"
    )


if __name__ == "__main__":
    main()

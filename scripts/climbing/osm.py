#!/usr/bin/env python3
"""OpenStreetMap climbing hierarchy, from Geofabrik extracts.

Two reads per extract, because a climbing area is a relation and a relation
comes after its members in the file:

  pass 1  relations with climbing tags, and who belongs to whom;
  pass 2  nodes and ways, now that the member ids are known, with locations
          enabled so a member way can be measured without a second index.

No extract is kept after parsing. One extract is on disk at a time, which is
what makes a world run possible on a small disk. State is recorded per extract
and a finished extract is never downloaded twice.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor

from .common import (
    OSM_RAW,
    SPOOL,
    bbox_of,
    centroid,
    coord_ok,
    count_value,
    download,
    ensure_dirs,
    http_bytes,
    now,
    read_json,
    slugify,
    write_json,
    write_jsonl,
)
from .geography import Atlas

INDEX_URL = "https://download.geofabrik.de/index-v1.json"
STATE_PATH = os.path.join(OSM_RAW, "state.json")
PLAN_PATH = os.path.join(OSM_RAW, "plan.json")
FAILURES = os.path.join(OSM_RAW, "failures.log")

SOURCE_ID = "osm_climbing"

GYM_LEISURE = {"sports_centre", "fitness_centre", "sports_hall", "climbing_gym"}

# pyosmium reports a member type as one character.
MEMBER_TYPE = {"n": "node", "w": "way", "r": "relation"}


def is_climbing(tags: dict) -> bool:
    if any(key == "climbing" or key.startswith("climbing:") for key in tags):
        return True
    if tags.get("site") == "climbing":
        return True
    sport = tags.get("sport") or ""
    return "climbing" in sport.split(";")


def is_out_of_scope(tags: dict) -> bool:
    """Via ferrata and indoor walls are not one of the four climbing segments."""
    if tags.get("via_ferrata"):
        return True
    if "via_ferrata" in (tags.get("sport") or ""):
        return True
    if tags.get("route") == "via_ferrata":
        return True
    return False


# The keys that can classify a feature. `TagList.get` runs in C++, so this is
# a handful of lookups per object instead of a Python loop over every tag.
CLIMBING_KEYS = (
    "climbing",
    "climbing:boulder",
    "climbing:sport",
    "climbing:trad",
    "climbing:toprope",
    "climbing:multipitch",
    "climbing:ice",
    "climbing:mixed",
    "climbing:dri",
    "climbing:dry",
    "climbing:aid",
    "climbing:speed",
    "climbing:deepwater",
)


def select_climbing_tags(taglist):
    """Return the full tag dict only when a climbing key is present.

    A country extract has tens of millions of nodes and almost none of them
    carry a climbing tag. Building a dict for every node was the slowest part
    of the first calibration; this asks the C++ tag list only for the keys that
    can match, and allocates a Python dict only for a hit.
    """
    for key in CLIMBING_KEYS:
        if taglist.get(key) is not None:
            return dict(taglist)
    if taglist.get("site") == "climbing":
        return dict(taglist)
    sport = taglist.get("sport")
    if sport and "climbing" in sport:
        return dict(taglist)
    return None


def is_indoor(tags: dict) -> bool:
    if tags.get("climbing") in {"gym", "training"}:
        return True
    if tags.get("building"):
        return True
    if (tags.get("leisure") or "") in GYM_LEISURE:
        return True
    if (tags.get("indoor") or "").lower() == "yes":
        return True
    return False


def kind_of(tags: dict, geometry_kind: str) -> str | None:
    climbing = (tags.get("climbing") or "").lower()
    if climbing == "boulder":
        return "boulder"
    if climbing == "crag":
        return "crag"
    if climbing == "area":
        return "area"
    if climbing in {"route", "route_bottom", "route_top", "gym", "training"}:
        return None
    if tags.get("site") == "climbing":
        return "area"
    natural = (tags.get("natural") or "").lower()
    if natural == "stone":
        return "boulder"
    if natural in {"cliff", "rock"}:
        return "crag"
    if climbing:
        return "crag"
    if "climbing" in (tags.get("sport") or ""):
        return "boulder" if geometry_kind == "point" and natural == "stone" else "crag"
    return None


def disciplines_of(tags: dict, kind: str) -> dict:
    """Source-stated capability. No tag, no discipline."""
    found = {}

    def add(name: str, value, basis: str):
        count = count_value(value)
        if count > 0:
            found[name] = {"count": count, "basis": basis}

    if kind == "boulder":
        found["bouldering"] = {"count": 1, "basis": "osm:climbing=boulder"}
    add("bouldering", tags.get("climbing:boulder"), "osm:climbing:boulder")
    add("sport", tags.get("climbing:sport"), "osm:climbing:sport")
    add("trad", tags.get("climbing:trad"), "osm:climbing:trad")
    add("top_rope", tags.get("climbing:toprope"), "osm:climbing:toprope")
    add("multi_pitch", tags.get("climbing:multipitch"), "osm:climbing:multipitch")
    add("ice", tags.get("climbing:ice"), "osm:climbing:ice")
    add("mixed", tags.get("climbing:mixed"), "osm:climbing:mixed")
    add("dry", tags.get("climbing:dry"), "osm:climbing:dry")
    return found


def _head_size(url: str) -> int:
    import urllib.request

    try:
        request = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Terrane/0.1"})
        with urllib.request.urlopen(request, timeout=60) as response:
            return int(response.headers.get("Content-Length") or 0)
    except Exception:
        return 0


def build_plan(refresh: bool = False) -> list:
    ensure_dirs(OSM_RAW, SPOOL)
    if os.path.exists(PLAN_PATH) and not refresh:
        plan = read_json(PLAN_PATH)
        if plan and all(entry.get("size") for entry in plan):
            return plan

    index_path = os.path.join(OSM_RAW, "geofabrik-index.json")
    if refresh or not os.path.exists(index_path):
        data = http_bytes(INDEX_URL, timeout=300)
        with open(index_path, "wb") as handle:
            handle.write(data)
    with open(index_path, encoding="utf-8") as handle:
        index = json.load(handle)

    entries = []
    for feature in index.get("features") or []:
        props = feature.get("properties") or {}
        url = (props.get("urls") or {}).get("pbf")
        if not url:
            continue
        rel = url.split("download.geofabrik.de/", 1)[-1]
        # Geofabrik now repeats the last path segment in the URL:
        # `europe/andorra/andorra-latest.osm.pbf`. Collapse that copy so a
        # continent can still be dropped as the parent of its countries.
        parts = rel.replace("-latest.osm.pbf", "").rstrip("/").split("/")
        if len(parts) > 1 and parts[-1] == parts[-2]:
            parts = parts[:-1]
        cover = "/".join(parts)
        entries.append(
            {
                "id": props.get("id"),
                "name": props.get("name") or props.get("id"),
                "url": url,
                "cover": cover,
                "region": cover.split("/")[0],
                "iso1": props.get("iso3166-1:alpha2"),
                "iso2": props.get("iso3166-2"),
            }
        )

    covers = [entry["cover"] for entry in entries]
    leaves = [
        entry
        for entry in entries
        if entry["cover"].count("/") < 3
        and not any(
            other != entry["cover"] and other.startswith(entry["cover"] + "/")
            for other in covers
        )
    ]

    # Size first: the world run then leaves real coverage on every continent if
    # it is interrupted, instead of three quarters of Europe. HEAD requests are
    # independent, so they go out in parallel instead of 437 round trips.
    with ThreadPoolExecutor(max_workers=12) as pool:
        sizes = list(pool.map(_head_size, [entry["url"] for entry in leaves]))
    for entry, size in zip(leaves, sizes):
        entry["size"] = size

    # Geofabrik also publishes regional bundles (`europe/dach`, `asia/sea`,
    # `north-america/us-west`). They have no ISO code and no children, so the
    # leaf rule keeps them next to the countries and states they repeat. Drop
    # only the large ones: a small island bundle is the only coverage there is.
    kept = []
    dropped = []
    for entry in leaves:
        if entry.get("iso1") or entry.get("iso2") or entry["cover"].count("/") > 1:
            kept.append(entry)
        elif (entry.get("size") or 0) > 1_000_000_000:
            dropped.append(entry)
        else:
            kept.append(entry)
    leaves = kept
    leaves.sort(key=lambda entry: (entry.get("size") or 10**12, entry["id"]))
    write_json(PLAN_PATH, leaves)
    total = sum(entry["size"] for entry in leaves)
    write_json(
        os.path.join(OSM_RAW, "plan-meta.json"),
        {
            "planned": len(leaves),
            "bytes": total,
            "droppedAggregates": [
                {"id": entry["id"], "cover": entry["cover"], "bytes": entry.get("size")}
                for entry in dropped
            ],
            "generatedAt": now(),
        },
    )
    print(
        f"osm plan: {len(leaves)} extracts, {total / 1e9:.1f} GB "
        f"({len(dropped)} duplicate aggregates dropped)",
        flush=True,
    )
    return leaves


# ── pass 1: relations and membership ──────────────────────────────────────


class RelationPass:
    def __init__(self):
        self.relations = {}
        self.member_of = {}

    def apply(self, path: str):
        import osmium

        outer = self

        class Handler(osmium.SimpleHandler):
            def relation(self, relation):
                tags = select_climbing_tags(relation.tags)
                if tags is None:
                    return
                if is_indoor(tags) or is_out_of_scope(tags):
                    return
                members = [
                    {
                        "type": MEMBER_TYPE.get(member.type, str(member.type)),
                        "ref": member.ref,
                        "role": member.role or "",
                    }
                    for member in relation.members
                ]
                outer.relations[relation.id] = {"tags": tags, "members": members}
                # A feature belongs to the first climbing relation that names it.
                # Area and crag relations win over a route relation.
                rank = {"area": 0, "crag": 1}.get((tags.get("climbing") or "").lower(), 2)
                for member in members:
                    if member["type"] not in {"node", "way"}:
                        continue
                    key = (member["type"], member["ref"])
                    current = outer.member_of.get(key)
                    if current is None or rank < current[0]:
                        outer.member_of[key] = (rank, relation.id)

        Handler().apply_file(path)
        return self


# ── pass 2: geometry ───────────────────────────────────────────────────────


def _way_geometry(way):
    coords = []
    for node in way.nodes:
        try:
            location = node.location
        except Exception:
            continue
        if not coord_ok(location.lat, location.lon):
            continue
        coords.append((location.lon, location.lat))
    if not coords:
        return None, None, None
    closed = len(coords) >= 4 and coords[0] == coords[-1]
    rings = [list(coords)]
    geometry = {
        "type": "Polygon" if closed else "LineString",
        "coordinates": rings if closed else list(coords),
    }
    return geometry, "polygon" if closed else "line", coords


def harvest_extract(entry: dict, atlas: Atlas) -> dict:
    """Parse one extract into rows. Returns accounting for the state file."""
    import osmium

    ensure_dirs(SPOOL, OSM_RAW)
    filename = slugify(entry["cover"].replace("/", "-")) + ".osm.pbf"
    path = os.path.join(SPOOL, filename)
    expected = entry.get("size") or 0
    needed = int(expected * 1.05) + 250 * 1024 * 1024
    free = shutil.disk_usage(SPOOL).free
    if expected and free < needed:
        raise RuntimeError(
            f"not enough disk for {entry['cover']}: {free / 1e9:.1f} GB free, "
            f"need {needed / 1e9:.1f} GB"
        )
    download(entry["url"], path, expected_bytes=expected or None)

    started = time.monotonic()
    # A country extract has tens of millions of objects and a few hundred
    # climbing ones. `osmium tags-filter` in C++ cuts the file that the Python
    # passes must read, and `-R` keeps the members that form each area's tree.
    parsed_path = path
    filtered = os.path.join(SPOOL, slugify(entry["cover"].replace("/", "-")) + ".climbing.osm.pbf")
    if shutil.which("osmium"):
        filter_started = time.monotonic()
        subprocess.run(
            [
                "osmium",
                "tags-filter",
                "--overwrite",
                path,
                "-o",
                filtered,
                "nwr/climbing,climbing:boulder,climbing:sport,climbing:trad,"
                "climbing:toprope,climbing:multipitch,climbing:ice,climbing:mixed,"
                "climbing:dri,climbing:dry",
                "nwr/sport=climbing",
                "nwr/site=climbing",
            ],
            check=True,
        )
        parsed_path = filtered
        print(
            f"osm {entry['cover']}: filtered "
            f"{os.path.getsize(filtered) / 1e6:.1f} MB in "
            f"{time.monotonic() - filter_started:.0f}s",
            flush=True,
        )

    pass1 = RelationPass().apply(parsed_path)
    relations = pass1.relations
    member_of = pass1.member_of
    print(
        f"osm {entry['cover']}: pass1 relations={len(relations):,} "
        f"{time.monotonic() - started:.0f}s",
        flush=True,
    )

    needed_nodes = set()
    needed_ways = set()
    for relation in relations.values():
        for member in relation["members"]:
            if member["type"] == "node":
                needed_nodes.add(member["ref"])
            elif member["type"] == "way":
                needed_ways.add(member["ref"])

    node_coords = {}
    way_geoms = {}
    rows = []
    counts = {"node": 0, "way": 0, "relation": 0, "skipped_indoor": 0, "skipped_no_geometry": 0}

    outer_counts = counts

    class Handler(osmium.SimpleHandler):
        def node(self, node):
            if node.id in needed_nodes:
                node_coords[node.id] = (node.location.lon, node.location.lat)
            tags = select_climbing_tags(node.tags)
            if tags is None:
                return
            if is_indoor(tags) or is_out_of_scope(tags):
                outer_counts["skipped_indoor"] += 1
                return
            kind = kind_of(tags, "point")
            if kind is None:
                return
            lat, lon = node.location.lat, node.location.lon
            if not coord_ok(lat, lon):
                outer_counts["skipped_no_geometry"] += 1
                return
            parent = member_of.get(("node", node.id))
            outer_counts["node"] += 1
            rows.append(
                {
                    "element": "node",
                    "osmId": node.id,
                    "uid": f"node/{node.id}",
                    "kind": kind,
                    "tags": tags,
                    "lat": lat,
                    "lon": lon,
                    "geometry": {"type": "Point", "coordinates": [lon, lat]},
                    "geometryKind": "point",
                    "bbox": [lon, lat, lon, lat],
                    "parentOsmId": parent[1] if parent else None,
                    "timestamp": str(getattr(node, "timestamp", "") or ""),
                }
            )

        def way(self, way):
            if way.id in needed_ways:
                geometry, _, coords = _way_geometry(way)
                if coords:
                    way_geoms[way.id] = coords
            tags = select_climbing_tags(way.tags)
            if tags is None:
                return
            if is_indoor(tags) or is_out_of_scope(tags):
                outer_counts["skipped_indoor"] += 1
                return
            kind = kind_of(tags, "way")
            if kind is None:
                return
            geometry, geometry_kind, coords = _way_geometry(way)
            if not coords:
                outer_counts["skipped_no_geometry"] += 1
                return
            lat, lon = centroid(coords)
            if not coord_ok(lat, lon):
                outer_counts["skipped_no_geometry"] += 1
                return
            parent = member_of.get(("way", way.id))
            outer_counts["way"] += 1
            rows.append(
                {
                    "element": "way",
                    "osmId": way.id,
                    "uid": f"way/{way.id}",
                    "kind": kind,
                    "tags": tags,
                    "lat": lat,
                    "lon": lon,
                    "geometry": geometry,
                    "geometryKind": geometry_kind,
                    "bbox": bbox_of(coords),
                    "parentOsmId": parent[1] if parent else None,
                    "timestamp": str(getattr(way, "timestamp", "") or ""),
                }
            )

    # The filtered file is small, so the dense location index is cheap here.
    Handler().apply_file(parsed_path, locations=True)

    # Relations use the coordinates the member pass already collected.
    for relation_id, relation in relations.items():
        tags = relation["tags"]
        kind = kind_of(tags, "relation")
        if kind is None:
            continue
        points = []
        for member in relation["members"]:
            if member["type"] == "node" and member["ref"] in node_coords:
                points.append(node_coords[member["ref"]])
            elif member["type"] == "way" and member["ref"] in way_geoms:
                points.extend(way_geoms[member["ref"]])
        if not points:
            counts["skipped_no_geometry"] += 1
            continue
        lat, lon = centroid(points)
        bbox = bbox_of(points)
        if not coord_ok(lat, lon):
            counts["skipped_no_geometry"] += 1
            continue
        parent_rels = [
            member["ref"]
            for member in relation["members"]
            if member["type"] == "relation"
            and member["ref"] in relations
            and (relations[member["ref"]]["tags"].get("climbing") or "").lower() in {"area", "crag"}
        ]
        counts["relation"] += 1
        rows.append(
            {
                "element": "relation",
                "osmId": relation_id,
                "uid": f"relation/{relation_id}",
                "kind": kind,
                "tags": tags,
                "lat": lat,
                "lon": lon,
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "geometryKind": "bbox-center",
                "bbox": bbox,
                "parentOsmId": parent_rels[0] if parent_rels else None,
                "timestamp": "",
            }
        )

    out_rows = []
    for index, row in enumerate(rows):
        located = atlas.locate(row["lat"], row["lon"])
        disciplines = disciplines_of(row["tags"], row["kind"])
        tags = row["tags"]
        out_rows.append(
            {
                "src": SOURCE_ID,
                "uid": row["uid"],
                "kind": row["kind"],
                "name": (tags.get("name") or "").strip(),
                "lat": row["lat"],
                "lon": row["lon"],
                "country": located["country"],
                "region": located["region"],
                "pathTokens": [],
                "parentUid": f"relation/{row['parentOsmId']}" if row["parentOsmId"] else None,
                "parentName": "",
                "tags": tags,
                "geometry": row["geometry"],
                "geometryKind": row["geometryKind"],
                "bbox": row["bbox"],
                "osmType": row["element"],
                "osmId": row["osmId"],
                "sourceUrl": f"https://www.openstreetmap.org/{row['element']}/{row['osmId']}",
                "timestamp": row["timestamp"],
                "extract": entry["cover"],
                "extractTimestamp": entry.get("timestamp") or "",
                "mpId": tags.get("ref:mountainproject") or tags.get("mountainproject:id") or "",
                "disciplines": disciplines,
                "description": tags.get("description") or "",
            }
        )

    print(
        f"osm {entry['cover']}: pass2 rows={len(out_rows):,} "
        f"{time.monotonic() - started:.0f}s total",
        flush=True,
    )

    path_rows = os.path.join(OSM_RAW, slugify(entry["cover"].replace("/", "-")) + ".ndjson")
    write_jsonl(path_rows, out_rows)
    size = os.path.getsize(path)
    for stale in (path, filtered):
        if os.path.exists(stale):
            os.remove(stale)

    return {
        "id": entry["cover"],
        "name": entry.get("name") or entry["id"],
        "url": entry["url"],
        "cover": entry["cover"],
        "region": entry["region"],
        "bytes": size,
        "rows": len(out_rows),
        "rawFeatures": counts["node"] + counts["way"] + counts["relation"],
        "kinds": {
            kind: sum(1 for row in out_rows if row["kind"] == kind)
            for kind in ("boulder", "crag", "area")
        },
        "skipped": {
            "indoor": counts["skipped_indoor"],
            "no_geometry": counts["skipped_no_geometry"],
        },
        "status": "parsed",
        "finishedAt": now(),
    }


def _load_state() -> dict:
    return read_json(STATE_PATH, {"extracts": {}, "startedAt": None}) or {"extracts": {}}


def _save_state(state: dict) -> None:
    write_json(STATE_PATH, state)


def harvest(
    *,
    only: list[str] | None = None,
    region: str | None = None,
    limit: int | None = None,
    refresh: bool = False,
    force: bool = False,
) -> dict:
    ensure_dirs(OSM_RAW, SPOOL)
    # One harvest runs at a time by design. A part file can only belong to the
    # extract that was downloading when the last run stopped, and its name is
    # per extract, so the next attempt resumes it with a Range request instead
    # of throwing the bytes away.
    plan = build_plan(refresh=refresh)
    state = _load_state()
    state.setdefault("extracts", {})
    if not state.get("startedAt"):
        state["startedAt"] = now()

    selected = plan
    if only:
        wanted = set(only)
        selected = [
            entry
            for entry in selected
            if entry["cover"] in wanted
            or entry["id"] in wanted
            or any(entry["cover"].endswith("/" + w) for w in wanted)
        ]
    if region:
        selected = [entry for entry in selected if entry["region"] == region]
    if limit:
        selected = selected[:limit]

    atlas = Atlas()
    done = 0
    failures = 0
    for entry in selected:
        key = entry["cover"]
        previous = state["extracts"].get(key) or {}
        rows_path = os.path.join(OSM_RAW, slugify(key.replace("/", "-")) + ".ndjson")
        if (
            previous.get("status") == "parsed"
            and os.path.exists(rows_path)
            and not force
            and not refresh
        ):
            continue
        try:
            record = harvest_extract(entry, atlas)
            state["extracts"][key] = record
            done += 1
            print(
                f"osm {key}: {record['rows']} rows "
                f"({record['kinds']['crag']} crags, {record['kinds']['boulder']} boulders, "
                f"{record['kinds']['area']} areas) {record['bytes'] / 1e6:.1f} MB",
                flush=True,
            )
        except Exception as err:  # noqa: BLE001 - an extract failure must not stop the world run
            failures += 1
            state["extracts"][key] = {
                **(state["extracts"].get(key) or {}),
                "id": key,
                "status": "failed",
                "error": str(err)[:500],
                "checkedAt": now(),
            }
            with open(FAILURES, "a", encoding="utf-8") as handle:
                handle.write(f"{now()} {key}: {err}\n")
            print(f"osm {key}: FAILED {err}", flush=True)
        _save_state(state)

    payload = summarize(state)
    payload["selected"] = len(selected)
    payload["newThisRun"] = done
    payload["failuresThisRun"] = failures
    write_json(os.path.join(OSM_RAW, "summary.json"), payload)
    return payload


def summarize(state: dict | None = None) -> dict:
    """Counts from the ledger, not from the last completed run.

    A build can run while a harvest is stopped, so the report must read the
    per-extract ledger. `summary.json` from a finished run would be stale.
    """
    state = state or _load_state()
    plan = read_json(PLAN_PATH, []) or []
    records = state.get("extracts") or {}
    parsed = [rec for rec in records.values() if rec.get("status") == "parsed"]
    return {
        "planned": len(plan),
        "parsed": len(parsed),
        "failed": sum(1 for rec in records.values() if rec.get("status") == "failed"),
        "rows": sum(rec.get("rows") or 0 for rec in parsed),
        "updatedAt": now(),
    }


def refresh_summary() -> dict:
    ensure_dirs(OSM_RAW)
    payload = summarize()
    write_json(os.path.join(OSM_RAW, "summary.json"), payload)
    return payload

#!/usr/bin/env python3
"""OpenStreetMap via ferrata routes, from Geofabrik extracts.

Two reads per extract, because a route relation comes after its members:

  pass 1  ferrata relations, their tags and their membership;
  pass 2  nodes and ways, with locations enabled, so a member way can be
          measured and a relation can be assembled without a second index.

The tag filter keeps the referenced members of every matched relation (`-R`),
because the equipped section is often only one member of a route relation.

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

from lib.geo import assemble_members

from . import qualify
from .common import (
    OSM_RAW,
    ROOT,
    SPOOL,
    bbox_of,
    centroid,
    coord_ok,
    download,
    ensure_dirs,
    geometry_length_m,
    geometry_points,
    http_bytes,
    now,
    read_json,
    read_jsonl,
    slugify,
    write_json,
    write_jsonl,
)
from .geography import Atlas

INDEX_URL = "https://download.geofabrik.de/index-v1.json"
SHARED_INDEX = os.path.join(ROOT, ".cache", "climbing", "raw", "osm", "geofabrik-index.json")
STATE_PATH = os.path.join(OSM_RAW, "state.json")
PLAN_PATH = os.path.join(OSM_RAW, "plan.json")
FAILURES = os.path.join(OSM_RAW, "failures.log")

SOURCE_ID = "osm_ferrata"
SKIPS = os.path.join(OSM_RAW, "skips.log")


class DiskSpaceError(RuntimeError):
    """The space guard stopped an extract. Not a source failure: skip and record."""

FILTER_EXPRESSIONS = (
    "nwr/highway=via_ferrata",
    "nwr/route=via_ferrata",
    "nwr/via_ferrata",
    "nwr/via_ferrata_scale",
    "nwr/climbing=route",
)

MEMBER_TYPE = {"n": "node", "w": "way", "r": "relation"}

# A yield order, not evidence: these countries and regions hold most documented
# ferrata, so a stopped world pass still leaves a useful alpine catalogue.
PRIORITY = (
    "europe/austria",
    "europe/switzerland",
    "europe/italy",
    "europe/germany",
    "europe/france",
    "europe/slovenia",
    "europe/slovakia",
    "europe/czechia",
    "europe/spain",
    "europe/andorra",
    "europe/liechtenstein",
    "europe/croatia",
    "europe/poland",
    "europe/romania",
    "europe/bulgaria",
    "europe/hungary",
    "europe/bosnia-herzegovina",
    "europe/montenegro",
    "europe/serbia",
    "europe/albania",
    "europe/north-macedonia",
    "europe/greece",
    "europe/portugal",
    "europe/belgium",
    "europe/netherlands",
    "europe/luxembourg",
    "europe/united-kingdom",
    "europe/ireland",
    "europe/norway",
    "europe/sweden",
    "europe/finland",
    "europe/denmark",
    "europe/iceland",
    "europe/turkey",
    "europe/ukraine",
    "europe/russia",
    "europe/belarus",
    "europe/estonia",
    "europe/latvia",
    "europe/lithuania",
    "europe/moldova",
    "europe/cyprus",
    "europe/malta",
    "north-america",
    "south-america",
    "asia",
    "africa",
    "australia-oceania",
)


def priority_of(cover: str) -> int:
    for index, prefix in enumerate(PRIORITY):
        if cover == prefix or cover.startswith(prefix + "/"):
            return index
    return len(PRIORITY)


def _head_size(url: str) -> int:
    import urllib.request

    try:
        request = urllib.request.Request(
            url, method="HEAD", headers={"User-Agent": "Terrane/0.1"}
        )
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
        if os.path.exists(SHARED_INDEX) and not refresh:
            # The climbing harvest already cached this index; copying it saves
            # a download and keeps the two plans consistent.
            shutil.copyfile(SHARED_INDEX, index_path)
        else:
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
        if not any(
            other != entry["cover"] and other.startswith(entry["cover"] + "/")
            for other in covers
        )
    ]

    with ThreadPoolExecutor(max_workers=12) as pool:
        sizes = list(pool.map(_head_size, [entry["url"] for entry in leaves]))
    for entry, size in zip(leaves, sizes):
        entry["size"] = size

    kept = []
    dropped = []
    for entry in leaves:
        if entry.get("iso1") or entry.get("iso2") or entry["cover"].count("/") > 1:
            kept.append(entry)
        elif (entry.get("size") or 0) > 1_000_000_000:
            dropped.append(entry)
        else:
            kept.append(entry)
    leaves = sorted(
        kept,
        key=lambda entry: (
            priority_of(entry["cover"]),
            entry.get("size") or 10**12,
            entry["id"],
        ),
    )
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
                if not relation.tags:
                    return
                tags = dict(relation.tags)
                if qualify.reject_reason(tags, tags.get("name", "")):
                    return
                members = [
                    {
                        "type": MEMBER_TYPE.get(member.type, str(member.type)),
                        "ref": member.ref,
                        "role": member.role or "",
                    }
                    for member in relation.members
                ]
                outer.relations[relation.id] = {
                    "tags": tags,
                    "members": members,
                    "version": getattr(relation, "version", None),
                    "timestamp": str(getattr(relation, "timestamp", "") or ""),
                    "user": str(getattr(relation, "user", "") or ""),
                    "changeset": getattr(relation, "changeset", None),
                }
                rank = 0 if (tags.get("route") or "").lower() == "via_ferrata" else 1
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


def _is_candidate(taglist) -> bool:
    """Cheap C++ tag lookups: only an object that can be a ferrata goes on."""
    if taglist.get("highway") == "via_ferrata":
        return True
    if taglist.get("route") == "via_ferrata":
        return True
    if taglist.get("via_ferrata") is not None:
        return True
    if taglist.get("via_ferrata_scale") is not None:
        return True
    if taglist.get("climbing") == "route":
        return True
    sport = taglist.get("sport")
    return bool(sport and "via_ferrata" in sport)


def _way_coords(way):
    coords = []
    for node in way.nodes:
        try:
            location = node.location
        except Exception:
            continue
        if not coord_ok(location.lat, location.lon):
            continue
        coords.append((location.lon, location.lat))
    return coords


def _relation_geometry(relation, way_coords, node_coords):
    """Assemble the member ways into connected parts. A gap is never bridged."""
    members = []
    for member in relation["members"]:
        if member["type"] == "way":
            coords = way_coords.get(member["ref"]) or []
            if len(coords) >= 2:
                members.append(
                    {
                        "type": "way",
                        "role": member["role"],
                        "geometry": [{"lon": lon, "lat": lat} for lon, lat in coords],
                    }
                )
    parts, _ = assemble_members(members, snap_m=25.0)
    if parts:
        if len(parts) == 1:
            return {"type": "LineString", "coordinates": parts[0]}, "line", len(parts)
        return {"type": "MultiLineString", "coordinates": parts}, "multiline", len(parts)
    points = [
        node_coords[member["ref"]]
        for member in relation["members"]
        if member["type"] == "node" and member["ref"] in node_coords
    ]
    if points:
        lat, lon = centroid(points)
        if coord_ok(lat, lon):
            return {"type": "Point", "coordinates": [lon, lat]}, "point", 1
    return None, None, 0


def _relation_attributes(relation, member_tags):
    attributes = qualify.attributes_of(relation["tags"])
    if "gradeRaw" not in attributes:
        values = [
            tags.get("via_ferrata_scale")
            for tags in member_tags
            if tags.get("via_ferrata_scale")
        ]
        if values:
            # Sections of one route often carry the grade; the most common value
            # is the route grade, and the basis says so.
            common = max(set(values), key=values.count)
            attributes["gradeRaw"] = {
                "value": common,
                "basis": "osm:via_ferrata_scale",
                "unit": "",
            }
            attributes["gradeSystem"] = {
                "value": "via_ferrata_scale",
                "basis": "osm:via_ferrata_scale",
                "unit": "",
            }
    return attributes


def harvest_extract(entry: dict, atlas: Atlas) -> dict:
    import osmium

    ensure_dirs(SPOOL, OSM_RAW)
    stem = slugify(entry["cover"].replace("/", "-"))
    path = os.path.join(SPOOL, stem + ".osm.pbf")
    expected = entry.get("size") or 0
    needed = int(expected * 1.05) + 250 * 1024 * 1024
    free = shutil.disk_usage(SPOOL).free
    if expected and free < needed:
        raise DiskSpaceError(
            f"not enough disk for {entry['cover']}: {free / 1e9:.1f} GB free, "
            f"need {needed / 1e9:.1f} GB"
        )
    download(entry["url"], path, expected_bytes=expected or None)

    started = time.monotonic()
    parsed_path = path
    filtered = os.path.join(SPOOL, stem + ".ferrata.osm.pbf")
    if shutil.which("osmium"):
        filter_started = time.monotonic()
        subprocess.run(
            ["osmium", "tags-filter", "--overwrite", "-R", path, "-o", filtered]
            + list(FILTER_EXPRESSIONS),
            check=True,
        )
        parsed_path = filtered
        print(
            f"osm {entry['cover']}: filtered "
            f"{os.path.getsize(filtered) / 1e6:.1f} MB in "
            f"{time.monotonic() - filter_started:.0f}s",
            flush=True,
        )
    else:
        print(
            f"osm {entry['cover']}: no osmium binary; reading the full extract",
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
    way_coords = {}
    way_tags = {}
    rows = []
    rejected = {}
    counters = {"node": 0, "way": 0, "relation": 0, "raw": 0}

    class Handler(osmium.SimpleHandler):
        def node(self, node):
            if node.id in needed_nodes:
                node_coords[node.id] = (node.location.lon, node.location.lat)
            if not node.tags or not _is_candidate(node.tags):
                return
            tags = dict(node.tags)
            counters["raw"] += 1
            name = (tags.get("name") or "").strip()
            reason = qualify.reject_reason(tags, name)
            if reason:
                rejected[reason] = rejected.get(reason, 0) + 1
                return
            lat, lon = node.location.lat, node.location.lon
            if not coord_ok(lat, lon):
                rejected["no_geometry"] = rejected.get("no_geometry", 0) + 1
                return
            counters["node"] += 1
            rows.append(
                {
                    "src": SOURCE_ID,
                    "uid": f"node/{node.id}",
                    "osmType": "node",
                    "osmId": node.id,
                    "version": getattr(node, "version", None),
                    "timestamp": str(getattr(node, "timestamp", "") or ""),
                    "user": str(getattr(node, "user", "") or ""),
                    "changeset": getattr(node, "changeset", None),
                    "kind": "ferrata",
                    "name": name,
                    "altName": (tags.get("alt_name") or "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "tags": tags,
                    "geometry": {"type": "Point", "coordinates": [lon, lat]},
                    "geometryKind": "point",
                    "bbox": [lon, lat, lon, lat],
                    "parts": 1,
                    "memberCount": 0,
                    "memberUids": [],
                    "parentUid": None,
                    "features": qualify.features_of(tags),
                    "attributes": qualify.attributes_of(tags),
                    "evidence": qualify.evidence_of(tags),
                    "description": qualify.description_of(tags),
                    "website": qualify.website_of(tags),
                    "sourceUrl": f"https://www.openstreetmap.org/node/{node.id}",
                    "extract": entry["cover"],
                    "extractTimestamp": entry.get("timestamp") or "",
                }
            )

        def way(self, way):
            needed = way.id in needed_ways
            if not way.tags and not needed:
                return
            ferrata = bool(way.tags) and _is_candidate(way.tags)
            if not ferrata and not needed:
                return
            coords = _way_coords(way)
            if not coords:
                if ferrata:
                    counters["raw"] += 1
                    rejected["no_geometry"] = rejected.get("no_geometry", 0) + 1
                return
            way_coords[way.id] = coords
            if not ferrata:
                return
            tags = dict(way.tags)
            way_tags[way.id] = tags
            counters["raw"] += 1
            name = (tags.get("name") or "").strip()
            reason = qualify.reject_reason(tags, name)
            if reason:
                rejected[reason] = rejected.get(reason, 0) + 1
                return
            lat, lon = centroid(coords)
            if not coord_ok(lat, lon):
                rejected["no_geometry"] = rejected.get("no_geometry", 0) + 1
                return
            parent = member_of.get(("way", way.id))
            counters["way"] += 1
            rows.append(
                {
                    "src": SOURCE_ID,
                    "uid": f"way/{way.id}",
                    "osmType": "way",
                    "osmId": way.id,
                    "version": getattr(way, "version", None),
                    "timestamp": str(getattr(way, "timestamp", "") or ""),
                    "user": str(getattr(way, "user", "") or ""),
                    "changeset": getattr(way, "changeset", None),
                    "kind": "ferrata",
                    "name": name,
                    "altName": (tags.get("alt_name") or "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "tags": tags,
                    "geometry": {"type": "LineString", "coordinates": list(coords)},
                    "geometryKind": "line",
                    "bbox": bbox_of(coords),
                    "parts": 1,
                    "memberCount": 0,
                    "memberUids": [],
                    "parentUid": f"relation/{parent[1]}" if parent else None,
                    "features": qualify.features_of(tags),
                    "attributes": qualify.attributes_of(tags),
                    "evidence": qualify.evidence_of(tags),
                    "description": qualify.description_of(tags),
                    "website": qualify.website_of(tags),
                    "sourceUrl": f"https://www.openstreetmap.org/way/{way.id}",
                    "extract": entry["cover"],
                    "extractTimestamp": entry.get("timestamp") or "",
                }
            )

    # The filtered file holds the matched ways but not their nodes, so pass 2
    # reads the extract itself and pyosmium builds the node index from it.
    # `sparse_mem_array` allocates by object count, not by ID range: OSM node
    # ids span billions even in a small extract, and `flex_mem` would grow to
    # gigabytes. Pass 1 still reads the small filtered file.
    Handler().apply_file(path, locations="sparse_mem_array")

    for relation_id, relation in relations.items():
        tags = relation["tags"]
        name = (tags.get("name") or "").strip()
        member_tags = [
            way_tags[member["ref"]]
            for member in relation["members"]
            if member["type"] == "way" and member["ref"] in way_tags
        ]
        geometry, geometry_kind, parts = _relation_geometry(
            relation, way_coords, node_coords
        )
        if not geometry:
            rejected["no_geometry"] = rejected.get("no_geometry", 0) + 1
            continue
        points = geometry_points(geometry)
        lat, lon = centroid(points)
        if not coord_ok(lat, lon):
            rejected["no_geometry"] = rejected.get("no_geometry", 0) + 1
            continue
        member_uids = [
            f"way/{member['ref']}"
            for member in relation["members"]
            if member["type"] == "way"
        ]
        features = set(qualify.features_of(tags))
        for item in member_tags:
            features.update(qualify.features_of(item))
        counters["relation"] += 1
        rows.append(
            {
                "src": SOURCE_ID,
                "uid": f"relation/{relation_id}",
                "osmType": "relation",
                "osmId": relation_id,
                "version": relation.get("version"),
                "timestamp": relation.get("timestamp") or "",
                "user": relation.get("user") or "",
                "changeset": relation.get("changeset"),
                "kind": "ferrata",
                "name": name,
                "altName": (tags.get("alt_name") or "").strip(),
                "lat": lat,
                "lon": lon,
                "tags": tags,
                "geometry": geometry,
                "geometryKind": geometry_kind,
                "bbox": bbox_of(points),
                "parts": parts,
                "memberCount": len(member_uids),
                "memberUids": member_uids,
                "parentUid": None,
                "features": sorted(features),
                "attributes": _relation_attributes(relation, member_tags),
                "evidence": qualify.evidence_of(tags),
                "description": qualify.description_of(tags),
                "website": qualify.website_of(tags),
                "sourceUrl": f"https://www.openstreetmap.org/relation/{relation_id}",
                "extract": entry["cover"],
                "extractTimestamp": entry.get("timestamp") or "",
            }
        )

    out_rows = []
    for row in rows:
        located = atlas.locate(row["lat"], row["lon"])
        row["country"] = located["country"]
        row["region"] = located["region"]
        row["lengthM"] = round(geometry_length_m(row["geometry"]), 1)
        out_rows.append(row)

    print(
        f"osm {entry['cover']}: pass2 rows={len(out_rows):,} "
        f"{time.monotonic() - started:.0f}s total",
        flush=True,
    )

    rows_path = os.path.join(OSM_RAW, stem + ".ndjson")
    write_jsonl(rows_path, out_rows)
    size = os.path.getsize(rows_path)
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
        "rawFeatures": counters["raw"],
        "kinds": {
            "relation": counters["relation"],
            "way": counters["way"],
            "node": counters["node"],
        },
        "rejected": rejected,
        "status": "parsed",
        "finishedAt": now(),
    }


def _load_state() -> dict:
    return read_json(STATE_PATH, {"extracts": {}, "startedAt": None}) or {"extracts": {}}


def _save_state(state: dict) -> None:
    write_json(STATE_PATH, state)


def harvest(
    only: list = None,
    region: str = None,
    limit: int = None,
    refresh: bool = False,
    force: bool = False,
) -> dict:
    ensure_dirs(OSM_RAW, SPOOL)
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
    skips = 0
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
        record = None
        error = None
        skipped = False
        for attempt in range(2):
            try:
                record = harvest_extract(entry, atlas)
                break
            except DiskSpaceError as err:
                # The space guard is not a source failure. A retry cannot help
                # while an extract holds the disk, so the leaf is skipped with
                # its reason and a later pass tries it again.
                error = err
                skipped = True
                break
            except Exception as err:  # noqa: BLE001 - retried once, then recorded
                error = err
                # A part file cut short by a dropped connection, or an extract
                # that osmium cannot read, stays broken on every retry. Clear
                # the spool and fetch the extract again, once.
                for name in os.listdir(SPOOL) if os.path.isdir(SPOOL) else []:
                    try:
                        os.remove(os.path.join(SPOOL, name))
                    except OSError:
                        pass
                if attempt == 0:
                    print(f"osm {key}: retry after {err}", flush=True)
                    time.sleep(5)
        if record is not None:
            state["extracts"][key] = record
            done += 1
            print(
                f"osm {key}: {record['rows']} rows "
                f"({record['kinds']['relation']} relations, {record['kinds']['way']} ways, "
                f"{record['kinds']['node']} nodes) {record['bytes'] / 1e6:.1f} MB "
                f"rejected {record['rejected']}",
                flush=True,
            )
        elif skipped:
            skips += 1
            state["extracts"][key] = {
                **(state["extracts"].get(key) or {}),
                "id": entry.get("id") or key,
                "cover": key,
                "url": entry.get("url"),
                "size": entry.get("size"),
                "status": "skipped",
                "reason": str(error)[:500],
                "checkedAt": now(),
            }
            with open(SKIPS, "a", encoding="utf-8") as handle:
                handle.write(f"{now()} {key}: {error}\n")
            print(f"osm {key}: SKIPPED {error}", flush=True)
        else:
            # One extract must not stop the world run.
            failures += 1
            state["extracts"][key] = {
                **(state["extracts"].get(key) or {}),
                "id": key,
                "status": "failed",
                "error": str(error)[:500],
                "checkedAt": now(),
            }
            with open(FAILURES, "a", encoding="utf-8") as handle:
                handle.write(f"{now()} {key}: {error}\n")
            print(f"osm {key}: FAILED {error}", flush=True)
        _save_state(state)

    payload = summarize(state)
    payload["selected"] = len(selected)
    payload["newThisRun"] = done
    payload["failuresThisRun"] = failures
    payload["skipsThisRun"] = skips
    write_json(os.path.join(OSM_RAW, "summary.json"), payload)
    return payload


def summarize(state: dict = None) -> dict:
    state = state or _load_state()
    plan = read_json(PLAN_PATH, []) or []
    records = state.get("extracts") or {}
    parsed = [rec for rec in records.values() if rec.get("status") == "parsed"]
    rejected = {}
    for rec in parsed:
        for key, value in (rec.get("rejected") or {}).items():
            rejected[key] = rejected.get(key, 0) + int(value or 0)
    failed = [rec for rec in records.values() if rec.get("status") == "failed"]
    skipped = [rec for rec in records.values() if rec.get("status") == "skipped"]
    # A leaf is pending when it is in the plan and has no finished record. The
    # ledger never hides a leaf: every planned leaf is parsed, skipped or failed.
    known = {
        rec.get("cover") or rec.get("id")
        for rec in records.values()
        if rec.get("status") in {"parsed", "failed", "skipped"}
    }
    world_pending = [entry["cover"] for entry in plan if entry["cover"] not in known]
    # The world plan is 513 leaves. A run reads the yield order in `only.txt`:
    # the alpine and Mediterranean leaves where ferrata are mapped. The ledger
    # measures "pending" inside that selection, and keeps the world total next
    # to it so neither number hides the other.
    selection_file = os.path.join(os.path.dirname(os.path.dirname(OSM_RAW)), "only.txt")
    selected_covers = None
    if os.path.exists(selection_file):
        with open(selection_file, encoding="utf-8") as handle:
            selected_covers = {
                item.strip() for item in handle.read().split(",") if item.strip()
            }
    selected_plan = (
        [entry["cover"] for entry in plan]
        if not selected_covers
        else [entry["cover"] for entry in plan if entry["cover"] in selected_covers]
    )
    pending = [cover for cover in selected_plan if cover not in known]
    return {
        "planned": len(plan),
        "selected": len(selected_plan),
        "parsed": len(parsed),
        "failed": len(failed),
        "skipped": len(skipped),
        "pending": len(pending),
        "pendingWorld": len(world_pending),
        "rows": sum(rec.get("rows") or 0 for rec in parsed),
        "rawFeatures": sum(rec.get("rawFeatures") or 0 for rec in parsed),
        "rejected": rejected,
        "failedLeaves": [
            {"cover": rec.get("cover") or rec.get("id"), "reason": rec.get("error") or ""}
            for rec in sorted(failed, key=lambda rec: str(rec.get("cover") or rec.get("id")))
        ],
        "skippedLeaves": [
            {"cover": rec.get("cover") or rec.get("id"), "reason": rec.get("reason") or ""}
            for rec in sorted(skipped, key=lambda rec: str(rec.get("cover") or rec.get("id")))
        ],
        "pendingLeaves": pending,
        "pendingWorldLeaves": world_pending,
        "updatedAt": now(),
    }


def refresh_summary() -> dict:
    ensure_dirs(OSM_RAW)
    payload = summarize()
    write_json(os.path.join(OSM_RAW, "summary.json"), payload)
    return payload


def load_raw_rows():
    """Every cached raw row, deduplicated by (source, uid)."""
    best = {}
    files = 0
    duplicates = 0
    for name in sorted(os.listdir(OSM_RAW)) if os.path.isdir(OSM_RAW) else []:
        if not name.endswith(".ndjson"):
            continue
        files += 1
        for row in read_jsonl(os.path.join(OSM_RAW, name)) or []:
            uid = row.get("uid")
            if not uid:
                continue
            key = (row.get("src"), uid)
            current = best.get(key)
            if current is not None:
                duplicates += 1
                if len(geometry_points(row.get("geometry"))) <= len(
                    geometry_points(current.get("geometry"))
                ):
                    continue
            best[key] = row
    return list(best.values()), {"files": files, "duplicates": duplicates}

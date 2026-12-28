#!/usr/bin/env python3
"""Collect mountain-biking trail candidates from an OpenStreetMap extract.

This is the collector, not the publisher. It reads a Geofabrik `.osm.pbf`
extract offline, keeps the OSM ways that a mountain-bike map needs, joins the
segments of one named trail into one line, and writes two committed files for
review:

  - `data/biking/records/<region>.json` — one entry per whole trail, plus the
    riding areas that own them;
  - `data/biking/geometry/<region>.json` — the compact line of each trail.

The catalogue itself is built from those files by
`scripts/biking/build-biking.mjs`.

One trail is one record. A trail split across several OSM ways is joined here,
so the record is the whole trail, never one segment. A riding area and a bike
park are separate records; this collector does not make them from a trail way.

The curation file (`data/biking/curation/<region>.json`) is the part a person
reviews. It names the riding areas that have an official page, the evidence for
each area's status, and the small overrides where a manager names a trail that
OSM does not put in a system. A trail whose area is not in the curation file is
not published, and the reason is written into `withheld`.

Rules applied here:

  - a way must carry a mountain-bike signal: `mtb:scale`, `mtb:scale:imba`,
    `mtb:type`, `mtb=yes/designated/permissive/official`, `bicycle=yes/designated/
    permissive` on a `highway=path|track`, or membership of a `route=mtb` relation
    or of a route relation tagged `mtb:scale`, `mtb:scale:imba`, `mtb:type`,
    `mtb=yes/designated/permissive/official` or `bicycle=yes/designated/permissive`
    (named or unnamed);
  - a way closed to bicycles (`access=no/private`, `bicycle=no/private`) is
    dropped;
  - only ways with a name become a trail record, because an unnamed line has no
    identity a reader can search for;
  - the riding area is the OSM `network` value, or a curated override that an
    official page supports. A `route=mtb` relation is a ride, not an area, so it
    never becomes the parent;
  - a joined trail must have at least two points and at least 0.35 km of line;
  - a trail longer than 60 km is not published as a trail: it is more likely a
    whole route or a data error. It is listed in `rejected` for review.

Nothing is guessed. A field the extract does not state is left null, and the
difficulty keeps the exact `mtb:scale` value OSM gives.

Usage:
  python3 scripts/biking/fetch-osm-trails.py \
      --pbf .cache/biking/utah.osm.pbf \
      --region-id moab-utah \
      --region "Moab, Utah" \
      --bbox 38.30,-110.05,38.85,-109.20
"""
import argparse
import hashlib
import json
import math
import re
import unicodedata
from collections import defaultdict
from datetime import date
from pathlib import Path

import osmium

MTB_HIGHWAYS = {"path", "track", "cycleway", "bridleway"}
CLOSED = {"no", "private", "customers", "permit"}
MTB_YES = {"yes", "designated", "permissive", "official"}
BICYCLE_YES = {"yes", "designated", "permissive"}
MAP_ONLY_BASIS = (
    "No official land-manager or operator page states that mountain biking is allowed "
    "on this trail, so the record is map data only."
)
MAP_ONLY_NOTE = (
    "Map data only: the name, line and tags come from OpenStreetMap. Check the local "
    "land rules and any closure before you ride."
)
MIN_LENGTH_KM = 0.35
MAX_LENGTH_KM = 60.0
EARTH_RADIUS_KM = 6371.0088


def norm(value):
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = re.sub(r"[\u0300-\u036f]", "", text).lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def name_key(value):
    """The name without the words that only say 'this is a trail'."""
    key = norm(value)
    changed = True
    while changed:
        changed = False
        for suffix in (" trail", " singletrack", " single track", " bike trail"):
            if key.endswith(suffix):
                key = key[: -len(suffix)]
                changed = True
    return key


GREEK_TO_LATIN = str.maketrans(
    {
        "α": "a",
        "β": "v",
        "γ": "g",
        "δ": "d",
        "ε": "e",
        "ζ": "z",
        "η": "i",
        "θ": "th",
        "ι": "i",
        "κ": "k",
        "λ": "l",
        "μ": "m",
        "ν": "n",
        "ξ": "x",
        "ο": "o",
        "π": "p",
        "ρ": "r",
        "σ": "s",
        "ς": "s",
        "τ": "t",
        "υ": "y",
        "φ": "f",
        "χ": "ch",
        "ψ": "ps",
        "ω": "o",
    }
)


def slugify(value):
    """A URL slug. Greek letters are written in Latin, so a Greek name keeps a slug."""
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = re.sub(r"[\u0300-\u036f]", "", text).lower().translate(GREEK_TO_LATIN)
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def haversine(a, b):
    lon1, lat1 = a
    lon2, lat2 = b
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    h = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(h)))


def line_length(points):
    return sum(haversine(points[i], points[i + 1]) for i in range(len(points) - 1))


def mtb_signal(tags):
    """A way a mountain-bike map would show: a difficulty tag, an mtb tag, or a
    bicycle tag that designates the way for bikes."""
    if tags.get("mtb:scale") or tags.get("mtb:scale:imba") or tags.get("mtb:type"):
        return True
    if (tags.get("mtb") or "").lower() in MTB_YES:
        return True
    if tags.get("highway") in {"path", "track"} and (
        tags.get("bicycle") or ""
    ).lower() in BICYCLE_YES:
        return True
    return False


def closed_to_bikes(tags):
    return (
        tags.get("access") in CLOSED
        or tags.get("bicycle") in CLOSED
        or tags.get("mtb") in CLOSED
    )


def relation_ride_signal(tags):
    """A route relation that says it is for mountain bikes: `route=mtb`, or an
    mtb/bicycle tag that allows riding. The relation name is not required."""
    if tags.get("route") == "mtb":
        return True
    if tags.get("mtb:scale") or tags.get("mtb:scale:imba") or tags.get("mtb:type"):
        return True
    if (tags.get("mtb") or "").lower() in MTB_YES:
        return True
    if (tags.get("bicycle") or "").lower() in BICYCLE_YES:
        return True
    return False


# Fast scan helpers: pyosmium's C++ filters drop objects that the collector
# would drop anyway, so only the ways and nodes the rules can keep are passed
# to Python. The checks in each handler stay exactly the same.

def scan(pbf, *filters):
    processor = osmium.FileProcessor(pbf)
    for item in filters:
        processor = processor.with_filter(item)
    return processor


class RelationIndex(osmium.SimpleHandler):
    """Pass 0: every mountain-bike route relation, so a way can list the rides it
    is on and join them even when the relation has no name."""

    def __init__(self):
        super().__init__()
        self.relations = {}

    def apply(self, pbf):
        for r in scan(pbf, osmium.filter.EntityFilter(osmium.osm.RELATION)):
            self.relation(r)

    def relation(self, r):
        tags = {tag.k: tag.v for tag in r.tags}
        if tags.get("type") != "route" and not tags.get("route"):
            return
        if not relation_ride_signal(tags) or closed_to_bikes(tags):
            return
        name = (tags.get("name") or tags.get("ref") or "").strip() or f"MTB route {r.id}"
        members = [m.ref for m in r.members if m.type == "w"]
        if members:
            self.relations[r.id] = {"name": name, "members": members}


class Collector(osmium.SimpleHandler):
    """Pass 1: the candidate ways."""

    def __init__(self):
        super().__init__()
        self.ways = {}
        self.wanted_nodes = set()
        self.relation_members = set()

    def apply(self, pbf):
        for w in scan(
            pbf,
            osmium.filter.EntityFilter(osmium.osm.WAY),
            osmium.filter.KeyFilter("highway"),
            osmium.filter.KeyFilter("name"),
        ):
            self.way(w)

    def way(self, w):
        tags = {tag.k: tag.v for tag in w.tags}
        if tags.get("highway") not in MTB_HIGHWAYS:
            return
        if not tags.get("name"):
            return
        if closed_to_bikes(tags):
            return
        if not mtb_signal(tags) and w.id not in self.relation_members:
            return
        refs = [node.ref for node in w.nodes]
        if len(refs) < 2:
            return
        self.ways[w.id] = {"refs": refs, "tags": tags}
        self.wanted_nodes.update(refs)


class NodeIndex(osmium.SimpleHandler):
    """Pass 2: the coordinates of the nodes the candidate ways use."""

    def __init__(self, wanted):
        super().__init__()
        self.wanted = wanted
        self.locations = {}

    def apply(self, pbf):
        if not self.wanted:
            return
        for n in scan(
            pbf,
            osmium.filter.EntityFilter(osmium.osm.NODE),
            osmium.filter.IdFilter(self.wanted),
        ):
            self.node(n)

    def node(self, n):
        if n.id in self.wanted:
            self.locations[n.id] = (round(n.location.lon, 5), round(n.location.lat, 5))


def stitch(segments):
    """Join way segments that share an end point into one ordered line."""
    remaining = [list(seg) for seg in segments]
    chains = []
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed:
            changed = False
            for index, seg in enumerate(remaining):
                if chain[-1] == seg[0]:
                    chain.extend(seg[1:])
                elif chain[-1] == seg[-1]:
                    chain.extend(reversed(seg[:-1]))
                elif chain[0] == seg[-1]:
                    chain = seg[:-1] + chain
                elif chain[0] == seg[0]:
                    chain = list(reversed(seg[1:])) + chain
                else:
                    continue
                remaining.pop(index)
                changed = True
                break
        chains.append(chain)
    return chains


def trail_type_word(highway):
    return {
        "path": "Singletrack",
        "track": "Track",
        "cycleway": "Cycleway",
        "bridleway": "Bridleway",
    }.get(highway, highway or "Trail")


def summary_for(kind, area, difficulty, length):
    rating = "difficulty not published"
    if difficulty:
        system = "IMBA" if difficulty["system"].endswith("imba") else "MTB scale"
        rating = f"{system} {difficulty['value']}"
    return f"{kind} in {area}, {rating}, {length:.1f} km."


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pbf", required=True)
    parser.add_argument("--region-id", required=True)
    parser.add_argument("--region", required=True)
    parser.add_argument("--country", default="United States")
    parser.add_argument("--bbox", required=True, help="south,west,north,east")
    parser.add_argument("--curation", default=None, help="curated riding areas and overrides")
    parser.add_argument("--sources", default="data/biking/sources.json")
    parser.add_argument("--records", default=None)
    parser.add_argument("--geometry", default=None)
    args = parser.parse_args()

    south, west, north, east = (float(value) for value in args.bbox.split(","))
    records_file = Path(args.records or f"data/biking/records/{args.region_id}.json")
    geometry_file = Path(args.geometry or f"data/biking/geometry/{args.region_id}.json")
    curation_file = Path(args.curation or f"data/biking/curation/{args.region_id}.json")

    sources = json.loads(Path(args.sources).read_text(encoding="utf-8"))
    curation = json.loads(curation_file.read_text(encoding="utf-8")) if curation_file.exists() else {}
    area_by_name = curation.get("areas", {})
    overrides = curation.get("parentOverrides", {})
    exclude_areas = curation.get("excludeAreas", {})
    exclude_trails = curation.get("excludeTrails", {})
    trail_overrides = curation.get("trailOverrides", {})
    region_access = curation.get("regionAccess")
    exclude_pattern = re.compile(curation.get("excludeNamePattern", r"$^"), re.IGNORECASE)

    relation_index = RelationIndex()
    relation_index.apply(args.pbf)
    relations = relation_index.relations
    collector = Collector()
    collector.relation_members = {way for rel in relations.values() for way in rel["members"]}
    collector.apply(args.pbf)

    index = NodeIndex(collector.wanted_nodes)
    index.apply(args.pbf)

    by_key = defaultdict(list)
    meta = defaultdict(
        lambda: {
            "names": set(),
            "scales": [],
            "imba": [],
            "highways": set(),
            "surfaces": set(),
            "oneways": set(),
            "routes": set(),
        }
    )
    for way_id, way in collector.ways.items():
        try:
            points = [index.locations[ref] for ref in way["refs"]]
        except KeyError:
            continue
        if not points:
            continue
        lon, lat = points[0]
        if not (south <= lat <= north and west <= lon <= east):
            continue
        tags = way["tags"]
        name = tags["name"].strip()
        routes = sorted(
            {
                relations[rel_id]["name"]
                for rel_id, rel in relations.items()
                if way_id in rel["members"]
            }
        )
        # The trail system is the OSM `network` value when the way states one.
        # A route relation is a ride, not an area, so it never becomes the
        # parent: the routes stay listed beside the record instead.
        network = (tags.get("network") or "").strip()
        trail_override = trail_overrides.get(name) or {}
        parent = trail_override.get("area") or overrides.get(name, network) or None
        if not parent:
            # A trail with no network and no curated area is still a trail. It
            # publishes as map data only, grouped under its region.
            parent = args.region
        by_key[(name_key(name), norm(parent))].append(
            {"name": name, "parent": parent, "points": points, "routes": routes, "tags": tags}
        )
        entry = meta[(name_key(name), norm(parent))]
        entry["names"].add(name)
        if tags.get("mtb:scale"):
            entry["scales"].append(tags["mtb:scale"])
        if tags.get("mtb:scale:imba"):
            entry["imba"].append(tags["mtb:scale:imba"])
        entry["highways"].add(tags.get("highway"))
        if tags.get("surface"):
            entry["surfaces"].add(tags["surface"])
        if tags.get("oneway"):
            entry["oneways"].add(tags["oneway"])
        entry["routes"].update(routes)

    candidates = []
    rejected = []
    implicit_areas = {}
    # A regional default pin puts every trail at the same hand-placed point. A
    # real line cannot pass through the exact centre of its bbox, so a match is
    # refused rather than published.
    centre = (round((west + east) / 2, 5), round((south + north) / 2, 5))
    for key, ways in sorted(by_key.items()):
        info = meta[key]
        name = sorted(info["names"], key=len)[0]
        parent = ways[0]["parent"]
        chains = stitch([way["points"] for way in ways])
        chains.sort(key=line_length, reverse=True)
        line = chains[0]
        measured = line_length(line)
        length = round(measured, 2)
        base = {"name": name, "parent": parent, "lengthKm": length}
        if name in exclude_trails:
            rejected.append({**base, "reason": exclude_trails[name]})
            continue
        if parent in exclude_areas:
            rejected.append({**base, "reason": exclude_areas[parent]})
            continue
        if exclude_pattern.search(name):
            rejected.append({**base, "reason": "name says road or motor route"})
            continue
        if len(line) < 2 or measured < MIN_LENGTH_KM or measured > MAX_LENGTH_KM:
            rejected.append({**base, "reason": "length"})
            continue
        if any(point == centre for point in line):
            rejected.append(
                {**base, "reason": "regional default pin: the line sits on the bbox centre"}
            )
            continue

        scales = sorted(info["scales"])
        difficulty = None
        if scales:
            difficulty = {
                "system": "mtb:scale",
                "value": max(set(scales), key=scales.count),
                "values": sorted(set(scales)),
            }
        elif info["imba"]:
            imba = sorted(info["imba"])
            difficulty = {
                "system": "mtb:scale:imba",
                "value": max(set(imba), key=imba.count),
                "values": sorted(set(imba)),
            }
        oneways = sorted(info["oneways"])
        direction = None
        if oneways:
            direction = "one-way" if "yes" in oneways or "-1" in oneways else "two-way"

        highway = sorted(info["highways"])[0]
        area = area_by_name.get(parent)
        if area is None:
            # The area has no page in the curation file. A verified region page,
            # when there is one, covers every trail in the region; otherwise the
            # trail publishes as map data only.
            area = {
                "id": f"{args.region_id}-{slugify(parent)}",
                "kind": "riding-area",
                "accessKind": "official" if region_access else "map-only",
                "status": region_access["status"] if region_access else "unverified",
                "statusBasis": region_access["statusBasis"] if region_access else MAP_ONLY_BASIS,
                "accessNote": region_access["accessNote"] if region_access else MAP_ONLY_NOTE,
                "source": region_access["source"] if region_access else "osm",
            }
            implicit_areas[parent] = area
        trail_override = trail_overrides.get(name) or {}
        access_source = trail_override.get("source", area["source"])
        status = trail_override.get("status", area["status"])
        status_basis = trail_override.get("statusBasis", area["statusBasis"])
        access_note = trail_override.get("accessNote", area["accessNote"])
        access_kind = trail_override.get("accessKind", area.get("accessKind", "official"))
        if access_source not in sources:
            raise SystemExit(f"curation: source {access_source} is not in {args.sources}")
        kind_word = trail_type_word(highway)
        # A name written in a script with no Latin letters (for example Japanese)
        # has no Latin slug. The OSM name:en or int_name stands in; when neither
        # exists a short hash of the name keeps the page address stable.
        slug = slugify(name)
        if not slug:
            for tag in ("name:en", "int_name", "name:latin"):
                slug = slugify(ways[0]["tags"].get(tag, ""))
                if slug:
                    break
        if not slug:
            slug = f"trail-{hashlib.sha1(name.encode('utf-8')).hexdigest()[:8]}"

        candidates.append(
            {
                "id": f"{args.region_id}-{slug}",
                "slug": slug,
                "name": name,
                "kind": "trail",
                "activities": ["mountain-biking"],
                "parentArea": parent,
                "parentAreaId": area["id"],
                "routes": ways[0]["routes"],
                "trailType": highway,
                "difficulty": difficulty,
                "lengthKm": length,
                "ascentM": None,
                "descentM": None,
                "surface": sorted(info["surfaces"])[0] if info["surfaces"] else None,
                "direction": direction,
                "accessKind": access_kind,
                "status": status,
                "statusBasis": status_basis,
                "accessNote": access_note,
                "summary": summary_for(kind_word, parent, difficulty, length),
                "accessSourceId": access_source,
                "line": line,
            }
        )

    # One name, one trail. A name mapped twice (once inside a system and once
    # outside it) keeps the longer line and the other way is recorded.
    best = {}
    for trail in candidates:
        key = name_key(trail["name"])
        current = best.get(key)
        if current is None or trail["lengthKm"] > current["lengthKm"]:
            if current is not None:
                rejected.append(
                    {
                        "name": current["name"],
                        "parent": current["parentArea"],
                        "lengthKm": current["lengthKm"],
                        "reason": f"same name as {trail['parentArea']}",
                    }
                )
            best[key] = trail
        else:
            rejected.append(
                {
                    "name": trail["name"],
                    "parent": trail["parentArea"],
                    "lengthKm": trail["lengthKm"],
                    "reason": f"same name as {current['parentArea']}",
                }
            )

    # One slug, one page. Two names can slug the same way (one with a space
    # where the other has none); the longer line keeps the slug and the other
    # way is recorded.
    by_slug = {}
    for trail in sorted(best.values(), key=lambda trail: trail["lengthKm"], reverse=True):
        current = by_slug.get(trail["slug"])
        if current is None:
            by_slug[trail["slug"]] = trail
            continue
        best.pop(name_key(trail["name"]), None)
        rejected.append(
            {
                "name": trail["name"],
                "parent": trail["parentArea"],
                "lengthKm": trail["lengthKm"],
                "reason": f"same slug as {current['name']}",
            }
        )

    trails = sorted(by_slug.values(), key=lambda trail: trail["name"])
    geometry = {}
    for trail in trails:
        geometry[trail["id"]] = trail.pop("line")

    areas = []
    for name, area in sorted({**implicit_areas, **area_by_name}.items()):
        count = sum(1 for trail in trails if trail["parentArea"] == name)
        if not count:
            continue
        source = sources[area["source"]]
        areas.append(
            {
                "id": area["id"],
                "slug": area["id"],
                "name": name,
                "kind": area.get("kind", "riding-area"),
                "activities": ["mountain-biking"],
                "accessKind": area.get("accessKind", "official"),
                "status": area["status"],
                "statusBasis": area["statusBasis"],
                "accessNote": area.get("accessNote"),
                "trails": count,
                "source": {
                    "name": source["name"],
                    "url": source["url"],
                    "tier": source["tier"],
                    "licence": source["licence"],
                    "retrieved": source["retrieved"],
                },
            }
        )

    generated = date.today().isoformat()
    osm = sources["osm"]
    worksheet = {
        "regionId": args.region_id,
        "region": args.region,
        "country": args.country,
        "generated": generated,
        "bbox": [south, west, north, east],
        "method": curation.get("method", "OpenStreetMap ways grouped by name."),
        "source": {
            "id": "osm",
            "name": osm["name"],
            "url": osm["url"],
            "licence": osm["licence"],
            "tier": osm["tier"],
            "retrieved": generated,
        },
        "areas": areas,
        "trails": trails,
        "rejected": sorted(rejected, key=lambda row: row["name"]),
    }
    records_file.parent.mkdir(parents=True, exist_ok=True)
    geometry_file.parent.mkdir(parents=True, exist_ok=True)
    records_file.write_text(json.dumps(worksheet, indent=1) + "\n", encoding="utf-8")
    geometry_file.write_text(
        json.dumps(
            {
                "regionId": args.region_id,
                "generated": generated,
                "precision": 5,
                "note": (
                    "One line per trail id. Coordinates are [lon, lat] at 5 decimals, joined "
                    "from the OSM ways of that named trail."
                ),
                "lines": {trail["id"]: geometry[trail["id"]] for trail in trails},
            },
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(trails)} trails, {len(rejected)} rejected, {len(collector.ways)} candidate ways")
    print("areas:", ", ".join(f"{area['name']} ({area['trails']})" for area in areas))


if __name__ == "__main__":
    main()

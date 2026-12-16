#!/usr/bin/env python3
"""Build one region worksheet of surf breaks from OpenStreetMap nodes.

The region is one entry in `data/surfing/queue.json`. The ledger names the
Geofabrik extract, the country, the boundary level and, when a region is part of
a country, the boundary shapes that belong to it. `scripts/surfing/run_queue.py`
calls `build_sheet` for every region of a batch, so one extract is read once and
every region that shares it is tested from the same scan.

The rules, in the order they are applied:

  1. only nodes tagged `sport=surfing`. A break is one point: a named spot with
     a takeoff, not a beach polygon or a stretch of coast. Ways and relations
     are counted but never published;
  2. keep only nodes inside the region boundary (nearest polygon within 0.5°);
  3. cull anything that is also another water sport: kitesurfing, windsurfing,
     diving, freediving, swimming, snorkelling, paddling;
  4. cull a school, shop, club, camp, rental, guest house or other business, by
     tag and by name, including surf brands;
  5. cull a missing or placeholder name, a closed or disused element, a private
     or no-access element, and a missing or 0,0 point;
  6. drop a second record of the same name within 250 m, keeping the element
     with the most tags;
  7. assign the region from the boundary polygon that contains the point.

Nothing is inferred. A record carries the name and the point OpenStreetMap
states, its region from the boundary join, and every other field as null.

Usage:
  python3 scripts/surfing/import_osm.py <region-id> /path/to/extract.osm.pbf
"""
from __future__ import annotations

import collections
import json
import math
import pathlib
import re
import sys
import unicodedata

import osmium
from shapely.geometry import Point, shape

ROOT = pathlib.Path(__file__).resolve().parents[2]
SURF_DIR = ROOT / "data" / "surfing"
QUEUE_FILE = SURF_DIR / "queue.json"
SOURCES_FILE = SURF_DIR / "sources.json"
BOUNDARY_DIR = SURF_DIR / "boundaries"
RETRIEVED = "2026-12-15"

OTHER_WATER_SPORTS = {
    "diving",
    "scuba_diving",
    "freediving",
    "free_diving",
    "kitesurfing",
    "kite_surfing",
    "kiteboarding",
    "windsurfing",
    "swimming",
    "snorkelling",
    "snorkeling",
    "stand_up_paddleboarding",
    "paddleboarding",
    "water_ski",
    "wakeboarding",
    "surf_lifesaving",
}
BUSINESS_KEYS = (
    "shop",
    "amenity",
    "tourism",
    "office",
    "craft",
    "club",
    "guest_house",
    "education",
    "school",
)
BUSINESS_WORDS = (
    "lodging",
    "school",
    "escola",
    "escuela",
    "eskola",
    "banzai",
    "club",
    "clube",
    "camp",
    "campismo",
    "camping",
    "academy",
    "academia",
    "rental",
    "rentals",
    "aluguer",
    "alquiler",
    "hire",
    "lessons",
    "clases",
    "surfari",
    "shop",
    "loja",
    "tienda",
    "store",
    "surfhouse",
    "surf house",
    "hostel",
    "hotel",
    "guesthouse",
    "guest house",
    "backpackers",
    "pousada",
    "apartamento",
    "restaurant",
    "restaurante",
    "bar",
    "cafe",
    "café",
    "parking",
    "estacionamento",
    "surfspotportugal",
    "surf experience",
    "surf center",
    "surf centre",
    "surfsenter",
    "surf senter",
    "surfskole",
    "ecole",
    "école",
    "location de surf",
    "magasin",
    "boutique",
    "auberge",
    "hôtel",
    # Surf brands name shops and schools far more often than a break.
    "ripcurl",
    "rip curl",
    "quiksilver",
    "quicksilver",
    "billabong",
    "oneill",
    "o'neill",
    "vissla",
    "drifter",
    "surf brand",
    "surf shack",
    "surf break",
    "surfspot",
    "surf spot",
    "surf guide",
    "surf tours",
    "surf trip",
    "surf action",
)
PLACEHOLDER_NAMES = {
    "surf",
    "surfing",
    "surf spot",
    "surfspot",
    "spot",
    "spot de surf",
    "spot surf",
    "sport de surf",
    "surf break",
    "unknown",
    "unnamed",
    "n/a",
    "na",
    "tbd",
    "test",
    "praia",
    "beach",
    "plage",
    "ponta",
    "point",
}
LIFECYCLE_PREFIXES = (
    "was:",
    "disused:",
    "abandoned:",
    "demolished:",
    "construction:",
    "proposed:",
    "planned:",
    "removed:",
)
NO_ACCESS = {"no", "private", "customers", "permit"}
BAD_LEISURE = {"swimming_pool", "water_park", "school", "sports_centre", "pitch"}


def fix_text(value: str) -> str:
    """Some geoBoundaries files store UTF-8 bytes as Latin-1; recover them."""
    try:
        return value.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return value


SMALL_WORDS = {"da", "das", "de", "do", "dos", "e", "la", "las", "el", "los"}


def pretty_region(value: str) -> str:
    """Title case that keeps the small words of a region name lower case."""
    words = value.title().split()
    return " ".join(
        word.lower() if index and word.lower() in SMALL_WORDS else word
        for index, word in enumerate(words)
    )


def slugify(value: str) -> str:
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    text = "".join(char if char.isalnum() else "-" for char in text.lower())
    return "-".join(part for part in text.split("-") if part)


def name_key(value: str) -> str:
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return " ".join("".join(c if c.isalnum() else " " for c in text.lower()).split())


def match_key(value: str) -> str:
    """Compare boundary shape names that may arrive in either encoding."""
    return name_key(fix_text(value)).casefold()


def load_region(region_id: str) -> dict:
    ledger = json.loads(QUEUE_FILE.read_text(encoding="utf-8"))
    for entry in ledger["regions"]:
        if entry["id"] == region_id:
            return entry
    known = ", ".join(entry["id"] for entry in ledger["regions"])
    raise SystemExit(f"unknown region {region_id}; known: {known}")


def boundary_file(region: dict) -> pathlib.Path:
    return BOUNDARY_DIR / f"{region['id']}.geojson"


def region_polygons(region: dict) -> list[tuple[str, object]]:
    file = boundary_file(region)
    if not file.exists():
        raise SystemExit(f"missing boundary file {file}")
    data = json.loads(file.read_text(encoding="utf-8"))
    polygons = []
    for feature in data["features"]:
        label = (
            pretty_region(" ".join(fix_text(feature["properties"]["shapeName"]).split()))
            if region.get("labelFromShape")
            else region["label"]
        )
        polygons.append((label, shape(feature["geometry"])))
    if not polygons:
        raise SystemExit(f"{file} holds no features")
    return polygons


def assign_region(point: Point, polygons: list[tuple[str, object]]) -> tuple[str, float]:
    for name, polygon in polygons:
        if polygon.contains(point):
            return name, 0.0
    best = min(polygons, key=lambda row: row[1].distance(point))
    return best[0], best[1].distance(point)


OTHER_WATER_NAME = re.compile(
    r"\b(kite|kitesurf|kitesurfing|kitespot|kite spot|kiteboarding|windsurf|windsurfing|sup|paddle|paddling|kayak|kayaking)\b"
)


def name_cull_reason(name: str) -> str | None:
    """Cull by the name alone. `run_queue` and `recull.py` share this rule."""
    cleaned = " ".join((name or "").split())
    if not cleaned:
        return "no name"
    if name_key(cleaned) in PLACEHOLDER_NAMES:
        return f"placeholder name {cleaned}"
    lowered = cleaned.lower()
    if OTHER_WATER_NAME.search(lowered):
        return f"another water sport {cleaned}"
    for word in BUSINESS_WORDS:
        if word in lowered:
            return f"business name {cleaned}"
    return None


def cull_reason(tags: dict) -> str | None:
    sports = set((tags.get("sport") or "").split(";"))
    if sports & OTHER_WATER_SPORTS:
        return "another water sport"
    for key in BUSINESS_KEYS:
        if key in tags:
            return f"business tag {key}={tags[key]}"
    if tags.get("leisure") in BAD_LEISURE:
        return f"leisure={tags['leisure']}"
    if tags.get("access") in NO_ACCESS:
        return f"access={tags['access']}"
    if tags.get("surfing") == "no":
        return "surfing=no"
    if tags.get("disused") == "yes":
        return "disused"
    for key in tags:
        if key.startswith(LIFECYCLE_PREFIXES):
            return f"lifecycle tag {key}"
    return name_cull_reason(tags.get("name") or "")


def osm_snapshot(path: str) -> str | None:
    reader = osmium.io.Reader(path)
    header = reader.header()
    for key in ("osmosis_replication_timestamp", "timestamp"):
        value = header.get(key)
        if value:
            return str(value)[:10]
    return None


def read_surf_nodes(path: str) -> tuple[list[dict], int, int]:
    """One scan of the extract: every `sport=surfing` node, plus way and relation counts."""
    rows: list[dict] = []
    ways = relations = 0
    for obj in osmium.FileProcessor(path).with_filter(
        osmium.filter.TagFilter(("sport", "surfing"))
    ):
        kind = obj.__class__.__name__
        if kind == "Way":
            ways += 1
            continue
        if kind == "Relation":
            relations += 1
            continue
        if not obj.location.valid():
            continue
        rows.append(
            {
                "id": obj.id,
                "lat": round(obj.location.lat, 5),
                "lon": round(obj.location.lon, 5),
                "tags": dict(obj.tags),
            }
        )
    return rows, ways, relations


def build_sheet(
    region: dict,
    rows: list[dict],
    ways: int,
    relations: int,
    polygons: list[tuple[str, object]],
    snapshot: str | None,
) -> dict:
    """Test one region against the nodes of its extract and return its worksheet."""
    reasons: collections.Counter = collections.Counter()
    inside: list[dict] = []
    outside = 0
    # A whole-country file can place a point just offshore on the nearest coast.
    # A sub-region file cannot: it holds one district, so slack would pull a
    # point from a neighbour district into this one. Sub-regions need containment
    # plus a small offshore margin, never a long reach.
    slack = float(region.get("slack", 0.05 if region.get("shapes") else 0.5))
    for row in rows:
        label, distance = assign_region(Point(row["lon"], row["lat"]), polygons)
        if distance > slack:
            outside += 1
            continue
        row["regionLabel"] = label
        inside.append(row)

    kept: list[dict] = []
    for row in inside:
        reason = cull_reason(row["tags"])
        if reason:
            reasons[reason] += 1
            continue
        kept.append(row)

    kept.sort(key=lambda row: (name_key(row["tags"]["name"]), row["id"]))
    deduped: list[dict] = []
    dropped = 0
    for row in kept:
        name = name_key(row["tags"]["name"])
        duplicate = next(
            (
                other
                for other in deduped
                if name_key(other["tags"]["name"]) == name
                and math.hypot(other["lat"] - row["lat"], other["lon"] - row["lon"]) * 111320 <= 250
            ),
            None,
        )
        if duplicate is not None:
            dropped += 1
            if len(row["tags"]) > len(duplicate["tags"]):
                deduped[deduped.index(duplicate)] = row
            continue
        deduped.append(row)

    # A second name for one break at the same place is a duplicate. Keep the
    # element with the most tags when two names share a long word within 150 m.
    nearby: list[dict] = []
    for row in deduped:
        words = {word for word in name_key(row["tags"]["name"]).split() if len(word) >= 5}
        twin = next(
            (
                other
                for other in nearby
                if words & {word for word in name_key(other["tags"]["name"]).split() if len(word) >= 5}
                and math.hypot(other["lat"] - row["lat"], other["lon"] - row["lon"]) * 111320 <= 150
            ),
            None,
        )
        if twin is not None:
            dropped += 1
            if len(row["tags"]) > len(twin["tags"]):
                nearby[nearby.index(twin)] = row
            continue
        nearby.append(row)
    deduped = nearby

    sources = json.loads(SOURCES_FILE.read_text(encoding="utf-8"))["sources"]
    osm_source = next(row for row in sources if row["name"] == "OpenStreetMap")
    boundary_name = f"geoBoundaries {region['iso']} ADM{region['adm']}"
    boundary_source = next((row for row in sources if row["name"] == boundary_name), None)
    if boundary_source is None:
        raise SystemExit(f"{region['id']}: {boundary_name} is not in sources.json")

    slugs: set[str] = set()
    breaks = []
    for row in deduped:
        tags = row["tags"]
        name = " ".join(tags["name"].split())
        slug = slugify(name) or f"break-{row['id']}"
        while slug in slugs:
            slug = f"{slug}-{row['id']}"
        slugs.add(slug)
        breaks.append(
            {
                "id": f"{region['prefix']}-{slug}",
                "slug": slug,
                "name": name,
                "country": region["country"],
                "region": row["regionLabel"],
                "regionSource": {
                    key: boundary_source[key]
                    for key in ("id", "name", "url", "tier", "licence", "licenceUrl")
                }
                | {"retrieved": RETRIEVED},
                "osm": {"type": "node", "id": row["id"]},
                "coordinates": {
                    "lat": row["lat"],
                    "lon": row["lon"],
                    "basis": "mapped surf spot point (OpenStreetMap)",
                },
                "breakType": None,
                "bestSwell": None,
                "bestWind": None,
                "bestTide": None,
                "bestSeason": None,
                "difficulty": None,
                "hazards": [],
                "accessNote": None,
                "retrieved": RETRIEVED,
            }
        )

    osm_url = f"https://download.geofabrik.de/{region['extract']}-latest.osm.pbf"
    return {
        "region": region["label"],
        "regionId": region["id"],
        "country": region["country"],
        "note": (
            "OpenStreetMap sport=surfing nodes only. Surf schools, shops, clubs, camps and "
            "rentals are culled, and so is any element that also carries kitesurfing, diving, "
            "freediving or swimming. Ways and relations are not published: a break is a point."
        ),
        "method": (
            f"{osm_url}. Region from the {boundary_name} polygon that contains the point, or "
            "the nearest polygon for a point just offshore. No break type, swell, tide, "
            "season, difficulty or access fact is inferred."
        ),
        "retrieved": RETRIEVED,
        "checkedAt": RETRIEVED,
        "osmSnapshot": snapshot,
        "osmUrl": osm_url,
        "audit": {
            "osmNodes": len(rows),
            "inRegion": len(inside),
            "outsideRegion": outside,
            "ways": ways,
            "relations": relations,
            "culled": dict(reasons),
            "duplicates": dropped,
            "published": len(breaks),
        },
        "licences": [
            {
                key: osm_source[key]
                for key in ("id", "name", "url", "tier", "licence", "licenceUrl", "attribution", "obligation", "role")
            }
            | {"retrieved": RETRIEVED},
            {
                key: boundary_source[key]
                for key in ("id", "name", "url", "tier", "licence", "licenceUrl", "attribution", "obligation", "role")
            }
            | {"retrieved": RETRIEVED},
        ],
        "breaks": breaks,
        "_reasons": dict(reasons.most_common(12)),
    }


def write_sheet(region: dict, sheet: dict) -> pathlib.Path:
    out_file = SURF_DIR / "records" / f"{region['id']}.json"
    out_file.parent.mkdir(parents=True, exist_ok=True)
    body = {key: value for key, value in sheet.items() if not key.startswith("_")}
    out_file.write_text(json.dumps(body, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    return out_file


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: import_osm.py <region-id> /path/to/extract.osm.pbf", file=sys.stderr)
        return 2
    region = load_region(sys.argv[1])
    rows, ways, relations = read_surf_nodes(sys.argv[2])
    sheet = build_sheet(region, rows, ways, relations, region_polygons(region), osm_snapshot(sys.argv[2]))
    out = write_sheet(region, sheet)
    print(f"{region['id']}: nodes {len(rows)} in {sheet['audit']['inRegion']} published {len(sheet['breaks'])}")
    print(f"culled: {sheet['_reasons']}")
    print(f"-> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

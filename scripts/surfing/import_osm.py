#!/usr/bin/env python3
"""Build the Portugal surf-break worksheet from an OpenStreetMap extract.

Input: a Geofabrik `portugal-latest.osm.pbf` extract and the geoBoundaries
Portugal ADM1 boundary file in `data/surfing/boundaries/`.

The rules, in the order they are applied:

  1. only nodes tagged `sport=surfing`. A break is one point: a named spot with
     a takeoff, not a beach polygon or a stretch of coast. Ways and relations
     are counted but never published;
  2. cull anything that is also another water sport: kitesurfing, windsurfing,
     diving, freediving, swimming, snorkelling, paddling;
  3. cull a school, shop, club, camp, rental, guest house or other business, by
     tag and by name;
  4. cull a missing or placeholder name, a closed or disused element, a private
     or no-access element, and a missing or 0,0 point;
  5. drop a second record of the same name within 250 m, keeping the element
     with the most tags;
  6. assign the district from the geoBoundaries ADM1 polygon that contains the
     point, or the nearest one when the point sits just offshore.

Nothing is inferred. A record carries the name and the point OpenStreetMap
states, its district from the boundary join, and every other field as null.

Usage:
  python3 scripts/surfing/import_osm.py /path/to/portugal.osm.pbf
"""
from __future__ import annotations

import collections
import json
import math
import pathlib
import sys
import unicodedata

import osmium
from shapely.geometry import Point, shape

ROOT = pathlib.Path(__file__).resolve().parents[2]
BOUNDARY_FILE = ROOT / "data" / "surfing" / "boundaries" / "prt-adm1.geojson"
OUT_FILE = ROOT / "data" / "surfing" / "records" / "portugal.json"
REGION_LABEL = "Portugal"
COUNTRY = "Portugal"
COUNTRY_PREFIX = "pt"
RETRIEVED = "2026-12-14"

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
    "school",
    "escola",
    "club",
    "clube",
    "camp",
    "campismo",
    "academy",
    "academia",
    "rental",
    "aluguer",
    "aluga",
    "shop",
    "loja",
    "store",
    "surfhouse",
    "surf house",
    "hostel",
    "hotel",
    "guesthouse",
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
    "ecole",
    "école",
    "location de surf",
    "magasin",
    "boutique",
    "auberge",
    "hôtel",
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

REGION_SOURCE = {
    "id": "geoboundaries-prt-adm1",
    "name": "geoBoundaries PRT ADM1",
    "url": "https://www.geoboundaries.org/api/current/gbOpen/PRT/ADM1/",
    "tier": "map-data",
    "licence": "ODbL 1.0",
    "licenceUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
    "retrieved": RETRIEVED,
}

LICENCES = [
    {
        "name": "OpenStreetMap",
        "url": "https://www.openstreetmap.org/copyright",
        "tier": "map-data",
        "licence": "ODbL 1.0",
        "licenceUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
        "attribution": "© OpenStreetMap contributors",
        "obligation": "Attribution. Share-alike applies to a publicly used derivative database; this catalogue is offered under the ODbL.",
        "role": "Break name and takeoff point.",
    },
    {
        "name": "geoBoundaries PRT ADM1",
        "url": "https://www.geoboundaries.org/",
        "tier": "map-data",
        "licence": "ODbL 1.0",
        "licenceUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
        "attribution": "geoBoundaries, boundaries from SNIG/DGT (Portugal)",
        "obligation": "Attribution. Share-alike applies to a publicly used derivative database.",
        "role": "District boundary join for the region field.",
    },
]


SMALL_WORDS = {"da", "das", "de", "do", "dos", "e"}


def fix_text(value: str) -> str:
    """The geoBoundaries file stores UTF-8 bytes as Latin-1; recover them."""
    try:
        return value.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return value


def pretty_region(value: str) -> str:
    """Title case that keeps Portuguese and French small words lower case."""
    words = fix_text(value).title().split()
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


def region_polygons() -> list[tuple[str, object]]:
    data = json.loads(BOUNDARY_FILE.read_text(encoding="utf-8"))
    regions = []
    for feature in data["features"]:
        name = pretty_region(feature["properties"]["shapeName"])
        regions.append((name, shape(feature["geometry"])))
    return regions


def assign_region(point: Point, regions: list[tuple[str, object]]) -> tuple[str, float]:
    for name, polygon in regions:
        if polygon.contains(point):
            return name, 0.0
    best = min(regions, key=lambda row: row[1].distance(point))
    return best[0], best[1].distance(point)


def cull_reason(tags: dict) -> str | None:
    sports = set((tags.get("sport") or "").split(";"))
    if sports & OTHER_WATER_SPORTS:
        return "another water sport"
    for key in BUSINESS_KEYS:
        if key in tags:
            return f"business tag {key}={tags[key]}"
    if tags.get("leisure") in {"swimming_pool", "water_park", "school"}:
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
    name = " ".join((tags.get("name") or "").split())
    if not name:
        return "no name"
    if name_key(name) in PLACEHOLDER_NAMES:
        return f"placeholder name {name}"
    lowered = name.lower()
    for word in BUSINESS_WORDS:
        if word in lowered:
            return f"business name {name}"
    return None


def osm_snapshot(path: str) -> str | None:
    reader = osmium.io.Reader(path)
    header = reader.header()
    for key in ("osmosis_replication_timestamp", "timestamp"):
        value = header.get(key)
        if value:
            return str(value)[:10]
    return None


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: import_osm.py /path/to/portugal.osm.pbf", file=sys.stderr)
        return 2
    path = sys.argv[1]
    if not BOUNDARY_FILE.exists():
        print(f"missing boundary file {BOUNDARY_FILE}", file=sys.stderr)
        return 2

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
    print(f"surf nodes {len(rows)}, ways {ways}, relations {relations}")

    regions = region_polygons()
    reasons: collections.Counter = collections.Counter()
    kept: list[dict] = []
    for row in rows:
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
    # element with the most tags when two names share a long word within
    # 150 m, the same rule the caving gate uses.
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

    slugs: set[str] = set()
    breaks = []
    for row in deduped:
        tags = row["tags"]
        name = " ".join(tags["name"].split())
        slug = slugify(name) or f"break-{row['id']}"
        while slug in slugs:
            slug = f"{slug}-{row['id']}"
        slugs.add(slug)
        region, distance = assign_region(Point(row["lon"], row["lat"]), regions)
        if distance > 0.5:
            reasons["region too far"] += 1
            continue
        breaks.append(
            {
                "id": f"{COUNTRY_PREFIX}-{slug}",
                "slug": slug,
                "name": name,
                "country": COUNTRY,
                "region": region,
                "regionSource": REGION_SOURCE,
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

    sheet = {
        "region": REGION_LABEL,
        "note": (
            "OpenStreetMap sport=surfing nodes only. Surf schools, shops, clubs, camps and "
            "rentals are culled, and so is any element that also carries kitesurfing, diving, "
            "freediving or swimming. Ways and relations are not published: a break is a point."
        ),
        "method": (
            "Geofabrik extract. District from the geoBoundaries ADM1 polygon that contains the "
            "point, or the nearest polygon for a point just offshore. No break type, swell, tide, "
            "season, difficulty or access fact is inferred."
        ),
        "retrieved": RETRIEVED,
        "checkedAt": RETRIEVED,
        "osmSnapshot": osm_snapshot(path),
        "licences": LICENCES,
        "breaks": breaks,
    }
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(json.dumps(sheet, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"culled {sum(reasons.values())}: {dict(reasons.most_common(12))}")
    print(f"deduped {dropped}")
    print(f"published {len(breaks)} breaks, {len({b['region'] for b in breaks})} regions -> {OUT_FILE}")
    print("regions:", dict(collections.Counter(b["region"] for b in breaks).most_common()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

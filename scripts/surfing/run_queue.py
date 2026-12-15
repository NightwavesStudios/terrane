#!/usr/bin/env python3
"""Run the coastal queue: download, boundary, test, worksheet, ledger.

The queue in `data/surfing/queue.json` is the ledger. This runner takes pending
entries in ledger order, up to `--limit`, and for each one:

  1. fetches the country boundary from geoBoundaries, refuses a share-alike
     boundary, records its licence in `data/surfing/sources.json`, and trims the
     polygons of the region into `data/surfing/boundaries/<id>.geojson`;
  2. downloads the Geofabrik extract when it is not already in the cache;
  3. reads every `sport=surfing` node of the extract once, so regions that share
     an extract cost one scan;
  4. runs the cull and writes `data/surfing/records/<id>.json`;
  5. writes the counts back to the ledger, so the next run resumes after it.

Finally it rebuilds the catalogue and runs the data gate.

Usage:
  python3 scripts/surfing/run_queue.py --limit 40
  python3 scripts/surfing/run_queue.py --ids mauritius,fiji --limit 2
  python3 scripts/surfing/run_queue.py --limit 5 --no-build

The next batch is the same command: it starts at the first pending entry.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import pathlib
import subprocess
import sys
import threading
import urllib.error
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from import_osm import (  # noqa: E402
    RETRIEVED,
    build_sheet,
    boundary_file,
    match_key,
    osm_snapshot,
    read_surf_nodes,
    region_polygons,
    write_sheet,
)

ROOT = pathlib.Path(__file__).resolve().parents[2]
SURF_DIR = ROOT / "data" / "surfing"
QUEUE = SURF_DIR / "queue.json"
SOURCES = SURF_DIR / "sources.json"
BOUNDARIES = SURF_DIR / "boundaries"
GEO_CACHE = pathlib.Path("/tmp/geo")
OSM_CACHE = pathlib.Path("/tmp/osm")
API = "https://www.geoboundaries.org/api/current/gbOpen/{iso}/ADM{adm}/"
CHUNK = 16 * 1024 * 1024
STREAMS = 32


class SkipRegion(Exception):
    """The region has no boundary with a usable licence."""


LICENCE_MAP = (
    ("open database license", ("ODbL 1.0", "https://opendatacommons.org/licenses/odbl/1-0/")),
    ("attribution 4.0", ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/")),
    ("3.0 igo", ("CC BY 3.0 IGO", "https://creativecommons.org/licenses/by/3.0/igo/")),
    ("attribution 3.0 igo", ("CC BY 3.0 IGO", "https://creativecommons.org/licenses/by/3.0/igo/")),
    ("attribution 3.0", ("CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/")),
    ("attribution 2.5", ("CC BY 2.5", "https://creativecommons.org/licenses/by/2.5/")),
    ("public domain dedication", ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")),
    ("cc0", ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")),
    ("etalab", ("Etalab Open Licence 2.0", "https://www.etalab.gouv.fr/licence-ouverte-open-licence/")),
    ("public domain", ("Public domain", "https://www.geoboundaries.org/")),
    (
        "open government canada",
        (
            "Open Government Licence – Canada 2.0",
            "https://open.canada.ca/en/open-government-licence-canada",
        ),
    ),
)


def licence_of(raw: str) -> tuple[str, str]:
    text = (raw or "").lower()
    if "share" in text and "alike" in text:
        raise SkipRegion(f"boundary licence is share-alike ({raw})")
    for key, mapped in LICENCE_MAP:
        if key in text:
            return mapped
    raise SkipRegion(f"boundary licence is not on the accepted list ({raw})")


USER_AGENT = "terrane-surf-queue/1.0 (+https://github.com/NightwavesStudios/terrane)"


def open_url(url: str, *, range_header: str | None = None, timeout: int = 60):
    headers = {"User-Agent": USER_AGENT}
    if range_header:
        headers["Range"] = range_header
    return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout)


def fetch_json(url: str) -> dict:
    with open_url(url) as response:
        return json.loads(response.read().decode("utf-8"))


def head_size(url: str) -> int:
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Range": "bytes=0-0"}
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        header = response.headers.get("Content-Range", "")
    try:
        return int(header.split("/")[1])
    except (IndexError, ValueError):
        raise SkipRegion(f"cannot size {url}")


def download(url: str, dest: pathlib.Path) -> None:
    size = head_size(url)
    if dest.exists() and dest.stat().st_size == size:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    part.mkdir(parents=True, exist_ok=True)
    total = (size + CHUNK - 1) // CHUNK
    errors: list[str] = []
    lock = threading.Lock()

    def one(index: int) -> None:
        start = index * CHUNK
        end = min(start + CHUNK, size) - 1
        want = end - start + 1
        target = part / f"{index:06d}"
        if target.exists() and target.stat().st_size == want:
            return
        for _ in range(5):
            try:
                with open_url(url, range_header=f"bytes={start}-{end}", timeout=60) as response:
                    data = response.read()
                if len(data) == want:
                    target.write_bytes(data)
                    return
            except Exception as error:  # noqa: BLE001 - retried below
                with lock:
                    errors.append(str(error))
        raise RuntimeError(f"chunk {index} failed")

    with concurrent.futures.ThreadPoolExecutor(max_workers=STREAMS) as pool:
        list(pool.map(one, range(total)))
    pieces = sorted(part.iterdir())
    if sum(piece.stat().st_size for piece in pieces) != size:
        raise RuntimeError(f"{dest.name}: chunk sum mismatch")
    with dest.open("wb") as out:
        for piece in pieces:
            out.write(piece.read_bytes())
    for piece in pieces:
        piece.unlink()
    part.rmdir()
    if dest.stat().st_size != size:
        raise RuntimeError(f"{dest.name}: size mismatch")


def boundary_source(iso: str, adm: int, meta: dict) -> dict:
    licence, licence_url = licence_of(meta.get("boundaryLicense", ""))
    return {
        "id": f"geoboundaries-{iso.lower()}-adm{adm}",
        "name": f"geoBoundaries {iso} ADM{adm}",
        "url": API.format(iso=iso, adm=adm),
        "tier": "map-data",
        "licence": licence,
        "licenceUrl": licence_url,
        "attribution": f"geoBoundaries, boundaries from {meta.get('boundarySource', 'the boundary publisher')}",
        "obligation": (
            "Attribution. Share-alike applies to a publicly used derivative database."
            if licence.startswith("ODbL")
            else "Attribution. No share-alike."
        ),
        "role": "Boundary join for the region field.",
        "retrieved": RETRIEVED,
    }


def ensure_boundary(region: dict) -> dict:
    iso, adm = region["iso"], region["adm"]
    GEO_CACHE.mkdir(parents=True, exist_ok=True)
    cache = GEO_CACHE / f"{iso}-ADM{adm}.geojson"
    try:
        meta = fetch_json(API.format(iso=iso, adm=adm))
    except urllib.error.HTTPError as error:
        if error.code == 404:
            raise SkipRegion(
                f"geoBoundaries has no ADM{adm} file for {region['country']}, "
                "so there is no boundary with a licence to name."
            )
        raise
    licence_of(meta.get("boundaryLicense", ""))  # raises before anything is written
    if not cache.exists():
        with open_url(meta["simplifiedGeometryGeoJSON"], timeout=120) as response:
            data = response.read()
        cache.write_bytes(data)
    features = json.loads(cache.read_text(encoding="utf-8"))["features"]
    wanted = region.get("shapes")
    if not wanted and region.get("label") and region["label"] != region["country"]:
        wanted = [region["label"]]
    if wanted:
        keys = {match_key(name) for name in wanted}
        picked = [f for f in features if match_key(f["properties"]["shapeName"]) in keys]
        found = {match_key(f["properties"]["shapeName"]) for f in picked}
        missing = sorted(name for name in wanted if match_key(name) not in found)
        if missing:
            raise SkipRegion(f"boundary shapes not found: {', '.join(missing)}")
    else:
        picked = features
    if not picked:
        raise SkipRegion("boundary file holds no matching feature")

    file = boundary_file(region)
    file.write_text(
        json.dumps(
            {
                "type": "FeatureCollection",
                "name": f"geoBoundaries {iso} ADM{adm}",
                "features": picked,
            },
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )

    registry = json.loads(SOURCES.read_text(encoding="utf-8"))
    source = boundary_source(iso, adm, meta)
    existing = {row["name"]: row for row in registry["sources"]}
    prior = existing.get(source["name"], {})
    if prior.get("licence") not in (None, source["licence"]):
        # The geoBoundaries API says only "Public Domain" for the USA file. The
        # registry keeps the more exact US Government work wording and its
        # usa.gov licence link, so use that row when the licence is the same.
        if source["licence"] == "Public domain" and "public domain" in prior["licence"].lower():
            source["licence"] = prior["licence"]
            source["licenceUrl"] = prior.get("licenceUrl", source["licenceUrl"])
        else:
            raise SkipRegion(
                f"licence for {source['name']} differs from the registry"
            )
    registry["sources"] = sorted(
        {row["name"]: row for row in [*registry["sources"], source]}.values(),
        key=lambda row: row["name"],
    )
    SOURCES.write_text(json.dumps(registry, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    return source


def ledger_write(ledger: dict) -> None:
    ledger["updated"] = RETRIEVED
    QUEUE.write_text(json.dumps(ledger, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def published_elsewhere(current_id: str) -> set[tuple[str, int]]:
    """Every OSM element another worksheet already publishes.

    One node is one break. When a broad region shares an extract with a small
    one, the small region takes the node; the broad region must not repeat it.
    """
    seen: set[tuple[str, int]] = set()
    for path in sorted((QUEUE.parent / "records").glob("*.json")):
        sheet = json.loads(path.read_text(encoding="utf-8"))
        if sheet.get("regionId") == current_id:
            continue
        for entry in sheet.get("breaks", []):
            osm = entry.get("osm")
            if not osm:
                continue
            seen.add((osm["type"], int(osm["id"])))
    return seen


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--ids", default="")
    parser.add_argument("--no-build", action="store_true")
    parser.add_argument("--prune", action="store_true", help="delete an extract after its last pending region")
    args = parser.parse_args()

    ledger = json.loads(QUEUE.read_text(encoding="utf-8"))
    wanted = {item.strip() for item in args.ids.split(",") if item.strip()}
    pending = [
        entry
        for entry in ledger["regions"]
        if entry["status"] == "pending" and (not wanted or entry["id"] in wanted)
    ][: args.limit]
    if not pending:
        print("nothing pending")
        return 0

    node_cache: dict[str, tuple[list[dict], int, int, str | None]] = {}
    used: dict[str, pathlib.Path] = {}
    OSM_CACHE.mkdir(parents=True, exist_ok=True)
    done = 0
    for region in pending:
        label = f"{region['id']} ({region['country']})"
        try:
            source = ensure_boundary(region)
            region["boundarySource"] = source["name"]
            extract = region["extract"]
            slug = extract.split("/")[-1]
            path = OSM_CACHE / f"{slug}.osm.pbf"
            url = f"https://download.geofabrik.de/{extract}-latest.osm.pbf"
            if slug not in node_cache:
                print(f"  download {extract}", flush=True)
                download(url, path)
                used[slug] = path
                rows, ways, relations = read_surf_nodes(str(path))
                node_cache[slug] = (rows, ways, relations, osm_snapshot(str(path)))
            rows, ways, relations, snapshot = node_cache[slug]
            sheet = build_sheet(region, rows, ways, relations, region_polygons(region), snapshot)
            elsewhere = published_elsewhere(region["id"])
            if elsewhere:
                kept = [
                    entry
                    for entry in sheet["breaks"]
                    if (entry["osm"]["type"], int(entry["osm"]["id"])) not in elsewhere
                ]
                dropped = len(sheet["breaks"]) - len(kept)
                if dropped:
                    reason = "already published in a smaller region"
                    sheet["breaks"] = kept
                    sheet["audit"]["published"] = len(kept)
                    sheet["audit"]["culled"][reason] = sheet["audit"]["culled"].get(reason, 0) + dropped
            write_sheet(region, sheet)
            audit = sheet["audit"]
            region["status"] = "done"
            region["counts"] = {
                "osmNodes": audit["osmNodes"],
                "inRegion": audit["inRegion"],
                "outsideRegion": audit["outsideRegion"],
                "published": audit["published"],
            }
            region["testedAt"] = RETRIEVED
            if audit["published"] < 3:
                culled = ", ".join(
                    f"{name} ({count})" for name, count in list(audit["culled"].items())[:3]
                )
                region["thin"] = True
                region["reason"] = (
                    f"Tested: {audit['published']} clean break"
                    f"{'s' if audit['published'] != 1 else ''} from {audit['inRegion']} node"
                    f"{'s' if audit['inRegion'] != 1 else ''} in region."
                    + (f" Culled: {culled}." if culled else "")
                    + " Too thin to publish; do not retry."
                )
            else:
                region["thin"] = False
                region["reason"] = None
            done += 1
            print(
                f"{label}: {audit['inRegion']}/{audit['osmNodes']} nodes in region, "
                f"{audit['published']} published",
                flush=True,
            )
        except SkipRegion as reason:
            region["status"] = "skipped"
            region["reason"] = str(reason)
            print(f"{label}: skipped ({reason})", flush=True)
        except Exception as error:  # noqa: BLE001 - recorded, not hidden
            region["status"] = "error"
            region["reason"] = str(error)
            print(f"{label}: error ({error})", flush=True)
        ledger_write(ledger)

    if args.prune:
        for slug, path in used.items():
            still_needed = any(
                other["status"] == "pending" and other["extract"].split("/")[-1] == slug
                for other in ledger["regions"]
            )
            if not still_needed and path.exists():
                path.unlink()

    print(f"\n{batch_summary(ledger)}")

    if not args.no_build:
        for command in (["node", "scripts/surfing/build-surfing.mjs"], ["node", "scripts/surfing/validate-surfing.mjs"]):
            result = subprocess.run(command, cwd=ROOT, check=False)
            if result.returncode != 0:
                print(f"{' '.join(command)} failed", file=sys.stderr)
                return result.returncode
    print(f"next batch: python3 scripts/surfing/run_queue.py --limit {args.limit}")
    return 0


def batch_summary(ledger: dict) -> str:
    counts: dict[str, int] = {}
    for entry in ledger["regions"]:
        counts[entry["status"]] = counts.get(entry["status"], 0) + 1
    return "ledger: " + ", ".join(f"{key} {value}" for key, value in sorted(counts.items()))


if __name__ == "__main__":
    raise SystemExit(main())

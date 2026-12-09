#!/usr/bin/env python3
"""OpenStreetMap alpine evidence: deferred and opt-in.

This stage exists so the dataset can grow later without a redesign. It is not
part of a normal build, because a second world pass over Geofabrik extracts is
about 76 GB of download and would compete with the climbing harvest that may be
running at the same time.

What it collects, per extract:

  natural=peak      a named summit with `ele` where stated;
  natural=glacier   a glacier, as environment evidence near an objective;
  natural=ridge     a named ridge, as a terrain feature;
  climbing=*        an alpine climbing feature, kept as evidence.

It writes its own ledger (`.cache/alpine/raw/osm/`), downloads one extract at a
time, deletes each after parsing, and never touches the climbing store or its
state. `osmium` (pyosmium) is the only dependency.

    python3 scripts/alpine/run.py osm --only europe/andorra
    python3 scripts/alpine/run.py osm --region europe --limit 5
"""

from __future__ import annotations

import json
import os
import time

from .common import OSM_RAW, ensure_dirs, now, read_json, today, write_json, write_jsonl

INDEX_URL = "https://download.geofabrik.de/index-v1.json"
STATE_PATH = os.path.join(OSM_RAW, "state.json")
PLAN_PATH = os.path.join(OSM_RAW, "plan.json")
SOURCE_URL = "https://download.geofabrik.de/"

NATURAL_KINDS = {"peak", "glacier", "ridge", "saddle", "volcano"}


def _plan(refresh: bool = False) -> list[dict]:
    ensure_dirs(OSM_RAW)
    cached = None if refresh else read_json(PLAN_PATH)
    if cached and cached.get("extracts"):
        return cached["extracts"]
    import urllib.request

    request = urllib.request.Request(
        INDEX_URL, headers={"User-Agent": "Terrane/0.1 (alpine evidence)"}
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        payload = json.load(response)
    extracts = []
    for feature in payload.get("features") or []:
        properties = feature.get("properties") or {}
        urls = properties.get("urls") or {}
        pbf = urls.get("pbf")
        if not pbf:
            continue
        extract_id = str(properties.get("id") or "")
        if not extract_id:
            continue
        extracts.append(
            {
                "id": extract_id,
                "name": str(properties.get("name") or extract_id),
                "region": extract_id.split("/")[0] if "/" in extract_id else "",
                "url": pbf,
                "bytes": properties.get("size"),
            }
        )
    write_json(PLAN_PATH, {"generated": today(), "extracts": extracts})
    return extracts


def _download(url: str, path: str, expected: int | None) -> None:
    import urllib.request

    tmp = path + ".part"
    offset = os.path.getsize(tmp) if os.path.exists(tmp) else 0
    headers = {"User-Agent": "Terrane/0.1 (alpine evidence)"}
    if offset:
        headers["Range"] = f"bytes={offset}-"
    for attempt in range(1, 5):
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=180) as response:
                resume = offset > 0 and getattr(response, "status", 200) == 206
                mode = "ab" if resume else "wb"
                with open(tmp, mode) as out:
                    while True:
                        chunk = response.read(1 << 20)
                        if not chunk:
                            break
                        out.write(chunk)
            break
        except Exception:  # noqa: BLE001 - retry a dropped connection
            if attempt == 4:
                raise
            time.sleep(5 * attempt)
    size = os.path.getsize(tmp) if os.path.exists(tmp) else 0
    if size == 0:
        raise RuntimeError(f"{url}: empty download")
    if expected and size < expected * 0.9:
        os.remove(tmp)
        raise RuntimeError(f"{url}: {size} bytes, expected about {expected}")
    os.replace(tmp, path)


def _read_extract(path: str) -> list[dict]:
    """Stream one PBF and keep only the tags this stage needs."""
    import osmium

    rows = []

    class Handler(osmium.SimpleHandler):
        def _take(self, obj):
            tags = {tag.k: tag.v for tag in obj.tags}
            natural = (tags.get("natural") or "").lower()
            climbing = tags.get("climbing")
            if natural not in NATURAL_KINDS and not climbing:
                return
            try:
                if obj.location.valid():
                    lat, lon = obj.location.lat, obj.location.lon
                else:
                    return
            except Exception:  # noqa: BLE001 - an area has no single location
                return
            rows.append(
                {
                    "uid": f"{obj.type_str[0]}/{obj.id}",
                    "kind": "peak"
                    if natural == "peak"
                    else "glacier"
                    if natural == "glacier"
                    else "ridge"
                    if natural == "ridge"
                    else "climbing"
                    if climbing
                    else natural,
                    "name": tags.get("name") or "",
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                    "elevation": tags.get("ele"),
                    "natural": natural or None,
                    "climbing": climbing,
                    "viaFerrata": tags.get("via_ferrata"),
                    "tags": {
                        key: value
                        for key, value in tags.items()
                        if key.startswith("climbing")
                        or key in {"natural", "ele", "name", "via_ferrata"}
                    },
                }
            )

        def node(self, item):
            self._take(item)

        def way(self, item):
            self._take(item)

        def area(self, item):
            self._take(item)

    handler = Handler()
    handler.apply_file(path, locations=True)
    return rows


def harvest(
    *,
    only: list[str] | None = None,
    region: str | None = None,
    limit: int | None = None,
    refresh: bool = False,
) -> dict:
    ensure_dirs(OSM_RAW, os.path.join(OSM_RAW, "spool"))
    plan = _plan(refresh=refresh)
    selected = plan
    if only:
        wanted = set(only)
        selected = [item for item in plan if item["id"] in wanted]
    elif region:
        selected = [item for item in plan if item["region"] == region]
    if limit:
        selected = selected[:limit]

    state = read_json(STATE_PATH, {"extracts": {}}) or {"extracts": {}}
    extracts = state.setdefault("extracts", {})
    spool = os.path.join(OSM_RAW, "spool")
    started = time.time()
    rows_total = 0
    failed = 0
    for item in selected:
        record = extracts.get(item["id"]) or {}
        if record.get("status") == "parsed":
            rows_total += int(record.get("rows") or 0)
            continue
        target = os.path.join(spool, item["id"].replace("/", "-") + ".osm.pbf")
        try:
            _download(item["url"], target, item.get("bytes"))
            rows = _read_extract(target)
            out = os.path.join(OSM_RAW, item["id"].replace("/", "-") + ".ndjson")
            write_jsonl(out, rows)
            extracts[item["id"]] = {
                "id": item["id"],
                "name": item["name"],
                "status": "parsed",
                "rows": len(rows),
                "kinds": _kinds(rows),
                "finishedAt": now(),
            }
            rows_total += len(rows)
            print(f"alpine osm {item['id']}: {len(rows):,} rows", flush=True)
        except Exception as err:  # noqa: BLE001 - recorded, not hidden
            failed += 1
            extracts[item["id"]] = {
                "id": item["id"],
                "name": item["name"],
                "status": "failed",
                "error": str(err)[:300],
                "failedAt": now(),
            }
            print(f"alpine osm {item['id']}: failed {err}", flush=True)
        finally:
            for name in (target, target + ".part"):
                if os.path.exists(name):
                    os.remove(name)
            write_json(STATE_PATH, state)

    summary = {
        "generated": today(),
        "planned": len(plan),
        "selected": len(selected),
        "parsed": sum(1 for row in extracts.values() if row.get("status") == "parsed"),
        "failed": sum(1 for row in extracts.values() if row.get("status") == "failed"),
        "rows": sum(int(row.get("rows") or 0) for row in extracts.values()),
        "newThisRun": rows_total,
        "failuresThisRun": failed,
        "seconds": round(time.time() - started, 1),
        "note": "deferred stage; not required by the core build",
    }
    write_json(os.path.join(OSM_RAW, "summary.json"), summary)
    return summary


def _kinds(rows: list[dict]) -> dict:
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["kind"]] = counts.get(row["kind"], 0) + 1
    return counts


def load() -> list[dict]:
    rows = []
    if not os.path.isdir(OSM_RAW):
        return rows
    for name in sorted(os.listdir(OSM_RAW)):
        if not name.endswith(".ndjson"):
            continue
        with open(os.path.join(OSM_RAW, name), encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line:
                    rows.append(json.loads(line))
    return rows


def summary() -> dict:
    return read_json(os.path.join(OSM_RAW, "summary.json"), {}) or {"status": "not run"}

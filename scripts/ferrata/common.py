#!/usr/bin/env python3
"""Shared plumbing for the via ferrata route pipeline.

The pipeline keeps four things apart, exactly as the climbing pipeline does:

* raw source rows (`.cache/ferrata/raw/`) — never edited, never deleted;
* a working relational store (`.cache/ferrata/ferrata.sqlite`);
* committed exports (`src/data/ferrata/`) built only from published rows;
* reports (`reports/ferrata/`) that say what was found and what was not.

Nothing here invents a record. A missing source field stays missing.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from lib.geo import (  # noqa: E402,F401
    assemble_members,
    haversine_m,
    line_length_m,
    name_key,
    normalize_name,
    point_to_polyline_m,
    simplify_line,
    split_line_parts,
)

CACHE = os.path.join(ROOT, ".cache", "ferrata")
RAW = os.path.join(CACHE, "raw")
OSM_RAW = os.path.join(RAW, "osm")
SPOOL = os.path.join(CACHE, "spool")
DB_PATH = os.path.join(CACHE, "ferrata.sqlite")

OUT_DIR = os.path.join(ROOT, "src", "data", "ferrata")
REPORTS = os.path.join(ROOT, "reports", "ferrata")
SOURCE_REGISTRY = os.path.join(ROOT, "src", "data", "sources.json")
SEED_DIR = os.path.join(ROOT, "data", "ferrata", "sources")

# The climbing pipeline already downloaded the Natural Earth polygons. Reading
# that copy is free and keeps this pipeline usable on a full disk.
CLIMBING_NE = os.path.join(ROOT, ".cache", "climbing", "naturalearth")
NE_DIR = os.path.join(CACHE, "naturalearth")

UA = "Terrane/0.1 (via ferrata routes; https://terrane.app)"
NAMESPACE = uuid.UUID("0b1f4d2c-7c31-5a0e-9a5f-3f1c2a9d8e42")

OSM_ENDPOINT = "https://download.geofabrik.de/"

# A record is a route when the source says it is protected climbing. These are
# the only bases a published row may carry.
STRONG_BASIS = (
    "osm:highway=via_ferrata",
    "osm:route=via_ferrata",
    "osm:via_ferrata",
    "osm:sport=via_ferrata",
)
MEDIUM_BASIS = (
    "osm:via_ferrata_scale",
    "osm:climbing=route",
)


def now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def today() -> str:
    return now()[:10]


def ensure_dirs(*paths: str) -> None:
    for path in paths or (CACHE, RAW, OSM_RAW, SPOOL, NE_DIR, OUT_DIR, REPORTS):
        os.makedirs(path, exist_ok=True)


def read_json(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except (FileNotFoundError, ValueError):
        return default


def write_json(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    os.replace(tmp, path)


def read_jsonl(path: str):
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except ValueError:
                continue


def write_jsonl(path: str, rows) -> int:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    count = 0
    with open(tmp, "w", encoding="utf-8") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
            count += 1
    os.replace(tmp, path)
    return count


def http_bytes(url: str, *, timeout: int = 120, attempts: int = 4, accept: str = "*/*") -> bytes:
    last = None
    for attempt in range(attempts):
        request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last = err
            time.sleep(2 + attempt * 3)
    raise RuntimeError(f"{url}: {last}")


def download(url: str, path: str, *, timeout: int = 180, expected_bytes: int = None) -> str:
    """Stream to a part file, confirm the size, then rename."""
    if os.path.exists(path) and os.path.getsize(path) > 0:
        size = os.path.getsize(path)
        if expected_bytes is None or 0.9 * expected_bytes <= size <= 1.1 * expected_bytes:
            return path
        os.remove(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".part"
    for attempt in range(1, 5):
        offset = os.path.getsize(tmp) if os.path.exists(tmp) else 0
        headers = {"User-Agent": UA}
        if offset:
            headers["Range"] = f"bytes={offset}-"
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=timeout) as response:
                resume = offset > 0 and getattr(response, "status", 200) == 206
                mode = "ab" if resume else "wb"
                with open(tmp, mode) as out:
                    while True:
                        chunk = response.read(1024 * 1024)
                        if not chunk:
                            break
                        out.write(chunk)
            break
        except Exception as err:  # noqa: BLE001 - retry a dropped connection
            if attempt == 4:
                raise
            print(f"download {url}: {err}; retry {attempt}/3", flush=True)
            time.sleep(5 * attempt)
    size = os.path.getsize(tmp)
    if size == 0:
        os.remove(tmp)
        raise RuntimeError(f"{url}: empty download")
    if expected_bytes is not None and size < expected_bytes * 0.9:
        os.remove(tmp)
        raise RuntimeError(f"{url}: {size} bytes, expected about {expected_bytes}")
    os.replace(tmp, path)
    return path


def slugify(value: str) -> str:
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower().replace("&", " and ")
    out = []
    last_dash = False
    for ch in text:
        if ch.isalnum():
            out.append(ch)
            last_dash = False
        elif not last_dash:
            out.append("-")
            last_dash = True
    slug = "".join(out).strip("-")
    return slug[:90] or "unnamed"


def stable_id(source_id: str, source_uid: str) -> str:
    return str(uuid.uuid5(NAMESPACE, f"terrane:ferrata:{source_id}:{source_uid}"))


def short_hash(value: str, length: int = 10) -> str:
    return hashlib.sha1(value.encode("utf-8")).hexdigest()[:length]


def coord_ok(lat, lon) -> bool:
    return (
        isinstance(lat, (int, float))
        and isinstance(lon, (int, float))
        and math.isfinite(lat)
        and math.isfinite(lon)
        and -90 <= lat <= 90
        and -180 <= lon <= 180
        and not (abs(lat) < 1e-9 and abs(lon) < 1e-9)
    )


def bbox_of(points):
    pts = [(lon, lat) for lon, lat in points if coord_ok(lat, lon)]
    if not pts:
        return None
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return [min(xs), min(ys), max(xs), max(ys)]


def centroid(points):
    pts = [(lon, lat) for lon, lat in points if coord_ok(lat, lon)]
    if not pts:
        return None, None
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)


def geometry_points(geometry) -> list:
    """Every [lon, lat] vertex of a GeoJSON point, line or multiline."""
    kind = (geometry or {}).get("type")
    coords = (geometry or {}).get("coordinates")
    if kind == "Point" and coords:
        return [(coords[0], coords[1])]
    if kind == "LineString":
        return [(p[0], p[1]) for p in coords or []]
    if kind == "MultiLineString":
        out = []
        for part in coords or []:
            out.extend((p[0], p[1]) for p in part)
        return out
    return []


def geometry_length_m(geometry) -> float:
    kind = (geometry or {}).get("type")
    coords = (geometry or {}).get("coordinates") or []
    if kind == "LineString":
        return line_length_m(coords)
    if kind == "MultiLineString":
        return sum(line_length_m(part) for part in coords)
    return 0.0


def truthy(value) -> bool:
    return str(value or "").strip().lower() not in {"", "no", "none", "false", "0"}


def _number(text: str) -> float:
    return float(re.search(r"[0-9]+(?:\.[0-9]+)?", text.replace(",", ".")).group(0))


def parse_length_m(value):
    """Read an OSM length value as metres. Returns None when it is not a length."""
    text = str(value or "").strip().lower()
    if not text:
        return None
    try:
        number = _number(text)
    except (AttributeError, ValueError):
        return None
    try:
        if "km" in text:
            number *= 1000.0
        elif "cm" in text:
            number /= 100.0
        elif "mi" in text:
            number *= 1609.344
        elif re.search(r"ft|feet|'", text):
            number *= 0.3048
    except TypeError:
        return None
    if not math.isfinite(number) or number <= 0 or number > 100000:
        return None
    return round(number, 1)


def parse_duration_min(value):
    """Read an OSM duration as minutes: ISO 8601, `2:30`, or `2 h 30 min`."""
    text = str(value or "").strip().lower()
    if not text:
        return None
    iso = re.fullmatch(r"p(?:t(?:(\d+)h)?(?:(\d+)m)?)?", text.replace(" ", ""))
    if iso and (iso.group(1) or iso.group(2)):
        return int(iso.group(1) or 0) * 60 + int(iso.group(2) or 0)
    clock = re.fullmatch(r"(\d{1,2}):(\d{2})", text)
    if clock:
        return int(clock.group(1)) * 60 + int(clock.group(2))
    hours = re.search(r"(\d+)\s*(?:h|hr|hour)", text)
    minutes = re.search(r"(\d+)\s*(?:m|min)", text)
    if hours or minutes:
        return int(hours.group(1) if hours else 0) * 60 + int(minutes.group(1) if minutes else 0)
    bare = re.fullmatch(r"(\d+)", text)
    if bare:
        return int(bare.group(1))
    return None

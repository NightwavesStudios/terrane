#!/usr/bin/env python3
"""Shared plumbing for the climbing hierarchy pipeline.

The pipeline keeps four things apart:

* raw source rows (`.cache/climbing/raw/`) — never edited, never deleted;
* a working relational store (`.cache/climbing/climbing.sqlite`);
* committed exports (`src/data/climbing/`) built only from published rows;
* reports (`reports/climbing/`) that say what was found and what was not.

Nothing here invents a record. A missing source field stays missing.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from lib.geo import haversine_m, name_key, normalize_name  # noqa: E402,F401

CACHE = os.path.join(ROOT, ".cache", "climbing")
RAW = os.path.join(CACHE, "raw")
OPENBETA_RAW = os.path.join(RAW, "openbeta")
OSM_RAW = os.path.join(RAW, "osm")
NE_DIR = os.path.join(CACHE, "naturalearth")
SPOOL = os.path.join(CACHE, "spool")
DB_PATH = os.path.join(CACHE, "climbing.sqlite")

OUT_DIR = os.path.join(ROOT, "src", "data", "climbing")
REPORTS = os.path.join(ROOT, "reports", "climbing")

SOURCE_REGISTRY = os.path.join(ROOT, "src", "data", "sources.json")
UA = "Terrane/0.1 (climbing hierarchy; https://terrane.app)"
NAMESPACE = uuid.UUID("6f2a36a0-6d5e-5a4b-9a3e-2f5f2f6a6c11")

OPENBETA_ENDPOINT = "https://api.openbeta.io/graphql"
OPENBETA_LICENCE = "CC0 1.0"
OSM_ENDPOINT = "https://download.geofabrik.de/"

DISCIPLINES = ("bouldering", "sport", "trad", "top_rope", "multi_pitch", "ice", "mixed", "dry")
SEGMENTS = ("bouldering", "single_pitch", "multi_pitch", "ice")
SEGMENT_LABELS = {
    "bouldering": "Bouldering",
    "single_pitch": "Single-Pitched Climbing",
    "multi_pitch": "Multi-Pitch Climbing",
    "ice": "Ice",
}

# Segment membership is a capability claim about an area, never a grade or a
# pitch count on a route. The basis is recorded on every row.
SEGMENT_OF = {
    "bouldering": "bouldering",
    "sport": "single_pitch",
    "trad": "single_pitch",
    "top_rope": "single_pitch",
    "multi_pitch": "multi_pitch",
    "ice": "ice",
    "mixed": "ice",
    "dry": "ice",
}


def now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def today() -> str:
    return now()[:10]


def ensure_dirs(*paths: str) -> None:
    for path in paths or (CACHE, RAW, OSM_RAW, OPENBETA_RAW, SPOOL, OUT_DIR, REPORTS):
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


def graphql(query: str, variables: dict | None = None, *, timeout: int = 120) -> dict:
    body = {"query": query}
    if variables is not None:
        body["variables"] = variables
    request = urllib.request.Request(
        OPENBETA_ENDPOINT,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": UA},
    )
    last = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                payload = json.load(response)
            if payload.get("errors"):
                raise RuntimeError(f"OpenBeta GraphQL: {payload['errors']}")
            return payload
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last = err
            time.sleep(2 + attempt * 3)
    raise RuntimeError(f"{OPENBETA_ENDPOINT}: {last}")


def download(url: str, path: str, *, timeout: int = 180, expected_bytes: int | None = None) -> str:
    """Stream to a part file, confirm the size, then rename."""
    if os.path.exists(path) and os.path.getsize(path) > 0:
        size = os.path.getsize(path)
        if expected_bytes is None or 0.9 * expected_bytes <= size <= 1.1 * expected_bytes:
            return path
        os.remove(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".part"
    # A world pass runs for hours over a home connection. A reset mid-download
    # must not throw away the bytes already on disk, so a retry asks for the
    # rest of the file and appends.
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
    # Geofabrik replaces an extract in place between the HEAD and the GET. A
    # small difference is a normal weekly update; a large shortfall is a
    # truncated download and must fail.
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
    return str(uuid.uuid5(NAMESPACE, f"terrane:climbing:{source_id}:{source_uid}"))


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


def bbox_of(points) -> list | None:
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


def count_value(value) -> int:
    """Read an OSM `climbing:*` value as a positive count, or 1 for yes."""
    if value is None:
        return 0
    text = str(value).strip().lower()
    if text in {"yes", "true", "1"}:
        return 1
    try:
        number = int(float(text))
    except ValueError:
        return 0
    return max(0, number)

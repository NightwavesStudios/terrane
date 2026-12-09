#!/usr/bin/env python3
"""Shared plumbing for the alpine dataset pipeline.

The pattern is the same as `scripts/climbing/`:

* raw source rows in `.cache/alpine/raw/` — never edited, never deleted;
* a working SQLite store (`.cache/alpine/alpine.sqlite`);
* a committed export (`src/data/alpine/`) built only from published rows;
* reports (`reports/alpine/`) that say what was found and what was not.

Nothing here invents a record. A missing source field stays missing.

Disk matters: the climbing world pass is downloading extracts while this runs,
so raw pages are stored as compact column arrays, not pretty JSON.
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
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from lib.geo import haversine_m, name_key, normalize_name  # noqa: E402,F401

CACHE = os.path.join(ROOT, ".cache", "alpine")
RAW = os.path.join(CACHE, "raw")
WIKIDATA_RAW = os.path.join(RAW, "wikidata")
OPENBETA_RAW = os.path.join(RAW, "openbeta")
OSM_RAW = os.path.join(RAW, "osm")
LOGS = os.path.join(CACHE, "logs")
DB_PATH = os.path.join(CACHE, "alpine.sqlite")
OUT_DIR = os.path.join(ROOT, "src", "data", "alpine")
REPORTS = os.path.join(ROOT, "reports", "alpine")
SOURCE_REGISTRY = os.path.join(ROOT, "src", "data", "sources.json")

UA = "Terrane/0.1 (alpine objectives; https://terrane.app)"
NAMESPACE = uuid.UUID("7c4b1d2e-9a63-5f0d-8f2a-1b6e2c9a4d77")

# The Wikidata Query Service is the canonical endpoint. It rate-limits hard
# during an outage (1 request / minute), so QLever's copy of Wikidata is tried
# first for bulk pages and WDQS is the fallback. Both are cached, so a retry
# costs nothing but time.
SPARQL_ENDPOINTS = (
    ("qlever", "https://qlever.dev/api/wikidata"),
    ("wdqs", "https://query.wikidata.org/sparql"),
)

PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
"""


def now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def today() -> str:
    return now()[:10]


def ensure_dirs(*paths: str) -> None:
    for path in paths or (CACHE, RAW, WIKIDATA_RAW, OPENBETA_RAW, OSM_RAW, LOGS, OUT_DIR, REPORTS):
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
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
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


def stable_id(kind: str, *parts: str) -> str:
    return str(uuid.uuid5(NAMESPACE, "terrane:alpine:" + ":".join([kind, *map(str, parts)])))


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


def parse_wkt_point(value: str):
    """`POINT(lon lat)` → (lat, lon) or (None, None)."""
    text = str(value or "")
    start = text.find("(")
    end = text.find(")", start + 1)
    if start < 0 or end < 0:
        return None, None
    parts = text[start + 1 : end].split()
    if len(parts) < 2:
        return None, None
    try:
        lon = float(parts[0])
        lat = float(parts[1])
    except ValueError:
        return None, None
    return (lat, lon) if coord_ok(lat, lon) else (None, None)


def number(value):
    """A SPARQL literal as a float, or None. Never a guess."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(str(value).replace(",", ""))
    except ValueError:
        return None


def http_json(url: str, *, timeout: int = 180, attempts: int = 3, accept: str = "application/json"):
    last = None
    for attempt in range(attempts):
        request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as err:
            last = err
            # 429 is a wait, not a failure. 400 and 404 are not retried.
            if err.code in (400, 404):
                raise
            time.sleep(5 + attempt * 10)
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last = err
            time.sleep(3 + attempt * 5)
    raise RuntimeError(f"{url}: {last}")


def sparql(query: str, *, timeout: int = 240) -> list[dict]:
    """Run one SELECT and return its bindings, trying each endpoint in turn.

    Every endpoint gets the full query, never a fragment, so a failed page is
    simply retried later from cache state. A throttle on WDQS can delay a run
    but cannot corrupt one.
    """
    body = query if query.lstrip().upper().startswith("PREFIX") else PREFIXES + query
    errors = []
    for name, endpoint in SPARQL_ENDPOINTS:
        url = endpoint + "?query=" + urllib.parse.quote(body)
        try:
            payload = http_json(
                url, timeout=timeout, attempts=2, accept="application/sparql-results+json"
            )
            return (payload.get("results") or {}).get("bindings") or []
        except Exception as err:  # noqa: BLE001 - try the next endpoint
            errors.append(f"{name}: {err}")
    raise RuntimeError("; ".join(errors))

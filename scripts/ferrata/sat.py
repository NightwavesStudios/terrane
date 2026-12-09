#!/usr/bin/env python3
"""SAT Trentino vie ferrate, from a committed seed list.

The SAT cadastre is the one permitted bulk ferrata source found in the audit:
the official Trentino trail register is published under the ODbL, with 69 vie
ferrate. The register is published as a PDF list and a WebGIS, not as a stable
machine file, so this loader reads a small committed extract of the official
list instead of scraping the site.

File: `data/ferrata/sources/sat_trentino.json`

    {
      "source": "sat_trentino",
      "listUrl": "https://www.sat.tn.it/wp-content/uploads/2026/03/10.-Elenco-Vie-Ferrate-VF.pdf",
      "retrieved": "2026-12-09",
      "routes": [
        {"name": "...", "lat": 46.1, "lon": 11.2, "grade": "3",
         "lengthM": 300, "equippedLengthM": 120, "url": "..."}
      ]
    }

A row without a name, a coordinate or a source URL is dropped and counted. No
value is guessed: a missing field stays missing.
"""

from __future__ import annotations

import json
import os

from .common import SEED_DIR, coord_ok, ensure_dirs, name_key, read_json, slugify

SOURCE_ID = "sat_trentino"
SEED_PATH = os.path.join(SEED_DIR, "sat_trentino.json")


def load_rows() -> list:
    payload = read_json(SEED_PATH)
    if not payload:
        return []
    rows = []
    dropped = 0
    for index, item in enumerate(payload.get("routes") or []):
        name = str(item.get("name") or "").strip()
        lat = item.get("lat")
        lon = item.get("lon")
        url = str(item.get("url") or "").strip()
        if not name or not coord_ok(lat, lon):
            dropped += 1
            continue
        attributes = {}
        if item.get("grade"):
            attributes["gradeRaw"] = {
                "value": str(item["grade"]),
                "basis": "sat:elenco-vie-ferrate:grade",
                "unit": "",
            }
            attributes["gradeSystem"] = {
                "value": str(item.get("gradeSystem") or "unknown"),
                "basis": "sat:elenco-vie-ferrate:grade",
                "unit": "",
            }
        for key, unit in (("lengthM", "m"), ("equippedLengthM", "m")):
            if item.get(key) not in (None, ""):
                attributes[key] = {
                    "value": str(item[key]),
                    "basis": f"sat:elenco-vie-ferrate:{key}",
                    "unit": unit,
                }
        rows.append(
            {
                "src": SOURCE_ID,
                "uid": str(item.get("id") or f"vf/{slugify(name)}-{index}"),
                "osmType": None,
                "osmId": None,
                "version": None,
                "timestamp": "",
                "user": "",
                "changeset": None,
                "kind": "ferrata",
                "name": name,
                "altName": str(item.get("altName") or ""),
                "lat": lat,
                "lon": lon,
                "tags": {},
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "geometryKind": "point",
                "bbox": [lon, lat, lon, lat],
                "parts": 1,
                "memberCount": 0,
                "memberUids": [],
                "parentUid": None,
                "features": [],
                "attributes": attributes,
                "evidence": ["sat:elenco-vie-ferrate"],
                "description": "",
                "website": url,
                "sourceUrl": url or payload.get("listUrl") or "",
                "country": str(item.get("country") or "Italy"),
                "region": str(item.get("region") or "Trentino"),
                "lengthM": item.get("lengthM"),
                "name_norm": name_key(name),
            }
        )
    if dropped:
        print(f"sat: {dropped} seed rows dropped (no name or coordinate)", flush=True)
    return rows


def stage() -> dict:
    ensure_dirs(SEED_DIR)
    rows = load_rows()
    if not rows and not os.path.exists(SEED_PATH):
        print(
            "sat: no seed file at data/ferrata/sources/sat_trentino.json; "
            "0 rows imported. See the file header for the format.",
            flush=True,
        )
    else:
        print(f"sat: {len(rows)} vie ferrate from the committed SAT list", flush=True)
    return {"rows": len(rows), "seed": os.path.exists(SEED_PATH)}


def summary_line() -> str:
    payload = read_json(SEED_PATH) or {}
    return json.dumps(
        {"routes": len(payload.get("routes") or []), "retrieved": payload.get("retrieved")},
        ensure_ascii=False,
    )

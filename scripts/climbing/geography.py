#!/usr/bin/env python3
"""Country and region lookup from Natural Earth, offline.

Bulk geocoding through Nominatim would break its usage policy, so the pipeline
uses the public-domain Natural Earth polygons instead. A point outside every
polygon (a sea stack, a coastal crag, a bad centroid) falls back to the nearest
polygon within 0.35 degrees and is marked with the distance.
"""

from __future__ import annotations

import json
import os

from .common import NE_DIR, download, ensure_dirs

ADMIN0_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_50m_admin_0_countries.geojson"
)
ADMIN1_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_50m_admin_1_states_provinces.geojson"
)

# OpenBeta stores a short token for some countries. The canonical value is the
# Natural Earth ADMIN name so the two sources can join on it.
COUNTRY_ALIASES = {
    "usa": "United States of America",
    "us": "United States of America",
    "united states": "United States of America",
    "united states of america": "United States of America",
    "u.s.a.": "United States of America",
    "uk": "United Kingdom",
    "great britain": "United Kingdom",
    "england": "United Kingdom",
    "scotland": "United Kingdom",
    "wales": "United Kingdom",
    "northern ireland": "United Kingdom",
    "russia": "Russia",
    "czech republic": "Czechia",
    "czechia": "Czechia",
    "south korea": "South Korea",
    "korea, south": "South Korea",
    "north korea": "North Korea",
    "korea, north": "North Korea",
    "ivory coast": "Ivory Coast",
    "cote d'ivoire": "Ivory Coast",
    "côte d'ivoire": "Ivory Coast",
    "vietnam": "Vietnam",
    "viet nam": "Vietnam",
    "laos": "Laos",
    "syria": "Syria",
    "bolivia": "Bolivia",
    "venezuela": "Venezuela",
    "tanzania": "Tanzania",
    "iran": "Iran",
    "moldova": "Moldova",
    "macedonia": "North Macedonia",
    "north macedonia": "North Macedonia",
    "swaziland": "eSwatini",
    "eswatini": "eSwatini",
    "cape verde": "Cabo Verde",
    "cabo verde": "Cabo Verde",
    "turkey": "Turkey",
    "türkiye": "Turkey",
    "burma": "Myanmar",
    "myanmar": "Myanmar",
    "congo (kinshasa)": "Democratic Republic of the Congo",
    "democratic republic of the congo": "Democratic Republic of the Congo",
    "congo (brazzaville)": "Republic of the Congo",
    "republic of the congo": "Republic of the Congo",
    "hong kong": "Hong Kong",
    "taiwan": "Taiwan",
}

COUNTRY_NAME_KEYS = ("ADMIN", "NAME_EN", "NAME")
REGION_NAME_KEYS = ("name", "NAME", "name_en")


def canonical_country(value: str | None) -> str:
    text = " ".join(str(value or "").split())
    if not text:
        return ""
    return COUNTRY_ALIASES.get(text.lower(), text)


def _rings(geometry):
    kind = (geometry or {}).get("type")
    coords = (geometry or {}).get("coordinates") or []
    if kind == "Polygon":
        return [coords]
    if kind == "MultiPolygon":
        return coords
    if kind == "GeometryCollection":
        out = []
        for part in geometry.get("geometries") or []:
            out.extend(_rings(part))
        return out
    return []


class Atlas:
    """Point-in-polygon over Natural Earth admin-0 and admin-1."""

    def __init__(self):
        from shapely.geometry import shape
        from shapely.strtree import STRtree

        ensure_dirs(NE_DIR)
        self.admin0_path = download(ADMIN0_URL, os.path.join(NE_DIR, "admin0.geojson"))
        self.admin1_path = download(ADMIN1_URL, os.path.join(NE_DIR, "admin1.geojson"))
        self.shape = shape
        self.countries = []
        self.regions = []
        for feature in json.load(open(self.admin0_path, encoding="utf-8"))["features"]:
            props = feature.get("properties") or {}
            name = next((props.get(k) for k in COUNTRY_NAME_KEYS if props.get(k)), "")
            geom = feature.get("geometry")
            if not name or not geom:
                continue
            try:
                self.countries.append((canonical_country(name), shape(geom)))
            except Exception:
                continue
        for feature in json.load(open(self.admin1_path, encoding="utf-8"))["features"]:
            props = feature.get("properties") or {}
            country = canonical_country(props.get("admin") or props.get("ADM0_A3") or "")
            name = next((props.get(k) for k in REGION_NAME_KEYS if props.get(k)), "")
            geom = feature.get("geometry")
            if not country or not name or not geom:
                continue
            try:
                self.regions.append((country, name, shape(geom)))
            except Exception:
                continue
        self.country_tree = STRtree([g for _, g in self.countries])
        self.region_tree = STRtree([g for _, _, g in self.regions])

    def locate(self, lat: float, lon: float) -> dict:
        from shapely.geometry import Point

        point = Point(lon, lat)
        country = self._country(point)
        region = self._region(point, country)
        return {"country": country or "", "region": region or ""}

    def _country(self, point) -> str:
        best = ""
        for index in self.country_tree.query(point):
            if self.countries[index][1].covers(point):
                best = self.countries[index][0]
                break
        if best:
            return best
        # A coastal feature can sit a few hundred metres outside a simplified
        # coastline. Take the nearest polygon only when it is close.
        if len(self.countries) == 0:
            return ""
        nearest = self.country_tree.nearest(point)
        geom = self.countries[nearest][1]
        if geom.distance(point) <= 0.35:
            return self.countries[nearest][0]
        return ""

    def _region(self, point, country: str) -> str:
        if not country:
            return ""
        hits = list(self.region_tree.query(point))
        best = ""
        for index in hits:
            region_country, name, geom = self.regions[index]
            if region_country == country and geom.covers(point):
                return name
            if region_country == country and not best:
                if geom.distance(point) <= 0.25:
                    best = name
        return best

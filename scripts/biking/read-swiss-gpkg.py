#!/usr/bin/env python3
"""Read the SchweizMobil Mountainbikeland GeoPackage (EPSG:2056) and print
one JSON route per official Swiss MTB stage, with WGS84 line segments.

Usage: python3 scripts/biking/read-swiss-gpkg.py /tmp/ch_mtb.gpkg > feed.json
"""
import json
import math
import sqlite3
import struct
import sys


def parse_gpkg(blob):
    """Decode a GeoPackage geometry blob into a list of WGS84-free lines."""
    flags = blob[3]
    env = (flags >> 1) & 7
    off = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]
    bo = "<" if blob[off] == 1 else ">"
    off += 1

    def read_line(pos):
        byte_order = blob[pos]
        endian = "<" if byte_order == 1 else ">"
        pos += 1
        typ = struct.unpack(endian + "I", blob[pos : pos + 4])[0]
        pos += 4
        z = typ >= 1000
        n = struct.unpack(endian + "I", blob[pos : pos + 4])[0]
        pos += 4
        pts = []
        for _ in range(n):
            if z:
                x, y, _zv = struct.unpack(endian + "ddd", blob[pos : pos + 24])
                pos += 24
            else:
                x, y = struct.unpack(endian + "dd", blob[pos : pos + 16])
                pos += 16
            pts.append((x, y))
        return pos, pts

    typ = struct.unpack(bo + "I", blob[off : off + 4])[0]
    off += 4
    lines = []
    base = typ % 1000
    if base in (5, 6):
        n = struct.unpack(bo + "I", blob[off : off + 4])[0]
        off += 4
        for _ in range(n):
            off, pts = read_line(off)
            lines.append(pts)
    elif base == 2:
        off, pts = read_line(off)
        lines = [pts]
    return lines


def lv95_to_wgs84(east, north):
    y = (east - 2600000.0) / 1000000.0
    x = (north - 1200000.0) / 1000000.0
    lat = (
        16.9023892
        + 3.238272 * x
        - 0.270978 * y * y
        - 0.002528 * x * x
        - 0.0447 * x * y * y
        - 0.0140 * x**3
    )
    lon = (
        2.6779094
        + 4.728982 * y
        + 0.791484 * y * x
        + 0.1306 * y * x * x
        - 0.0436 * y**3
    )
    return [round(lon * 100.0 / 36.0, 5), round(lat * 100.0 / 36.0, 5)]


def clean_path(pts):
    out = []
    for lon, lat in pts:
        if not (-180 <= lon <= 180 and -90 <= lat <= 90) or (lon == 0 and lat == 0):
            continue
        p = [round(lon, 5), round(lat, 5)]
        last = out[-1] if out else None
        if last is None or abs(last[0] - p[0]) > 0.000005 or abs(last[1] - p[1]) > 0.000005:
            out.append(p)
    return out


def main():
    gpkg = sys.argv[1]
    conn = sqlite3.connect(gpkg)
    route_map = {}
    for nr, name, typ in conn.execute(
        "select distinct NrR, NameR, Typ_TR from Route"
    ):
        if name:
            route_map[str(nr)] = (str(name), typ or "")

    stages = {}
    rows = conn.execute(
        "select fid, NrR, NrEtappe, Abwicklung, DistanzE, HoeheAbE, HoeheAufE, "
        "KonditionE, TechnikE, NameS, NameZ from Etappe"
    ).fetchall()
    for row in rows:
        fid, nr, stage, direction, length_km, up, down, kondition, technik, start, end = row
        nr = str(nr)
        if nr not in route_map:
            continue
        key = (nr, int(stage))
        prev = stages.get(key)
        if prev is None:
            stages[key] = (direction, fid, length_km, up, down, kondition, technik, start, end)
        elif prev[0] == "Rückweg" and direction != "Rückweg":
            stages[key] = (direction, fid, length_km, up, down, kondition, technik, start, end)

    routes = []
    for (nr, stage), meta in sorted(
        stages.items(), key=lambda item: (int(item[0][0]) if str(item[0][0]).isdigit() else 999999, item[0][0], item[0][1])
    ):
        direction, fid, length_km, up, down, kondition, technik, start, end = meta
        blob = conn.execute("select geom from Etappe where fid=?", (fid,)).fetchone()[0]
        raw_lines = parse_gpkg(blob)
        segments = []
        for raw in raw_lines:
            line = clean_path([lv95_to_wgs84(e, n) for e, n in raw])
            if len(line) >= 2:
                segments.append(line)
        if not segments:
            continue
        route_name, route_type = route_map[nr]
        name = f"{route_name}: {start} \u2013 {end} (Etappe {stage})"
        routes.append(
            {
                "name": name,
                "segments": segments,
                "props": {
                    "routeName": route_name,
                    "routeNumber": nr,
                    "stageNumber": stage,
                    "routeType": route_type,
                    "direction": direction,
                    "lengthKm": length_km,
                    "upM": up,
                    "downM": down,
                    "kondition": kondition,
                    "technik": technik,
                    "start": start,
                    "end": end,
                },
                "url": "https://data.geo.admin.ch/ch.astra.mountainbikeland/mountainbikeland/mountainbikeland_2056.gpkg",
            }
        )
    json.dump({"routes": routes}, sys.stdout, separators=(",", ":"), ensure_ascii=False)
    sys.stderr.write(f"swiss stages {len(routes)}\n")


if __name__ == "__main__":
    main()

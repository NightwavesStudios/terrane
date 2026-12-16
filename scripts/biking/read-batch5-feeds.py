#!/usr/bin/env python3
"""Convert batch-5 official feeds to simple route JSON for the harvest script.

Reads:
  /tmp/bayern/Mountainbikewege/Mountainbikewege.{shp,dbf}  (EPSG:25832)
  /tmp/qc_sentiers.json                                  (EPSG:32198)
Writes:
  /tmp/bayern_mtb.json
  /tmp/qc_mtb.json
"""
import json
import math
import struct
from collections import defaultdict

# GRS80 / WGS84 (NAD83 is treated as WGS84 within a few centimetres here)
A = 6378137.0
F = 1 / 298.257222101
E2 = F * (2 - F)
E = math.sqrt(E2)


def utm32n_to_wgs84(x, y):
    k0 = 0.9996
    x = x - 500000.0
    e1 = (1 - math.sqrt(1 - E2)) / (1 + math.sqrt(1 - E2))
    ep2 = E2 / (1 - E2)
    M = y / k0
    mu = M / (A * (1 - E2 / 4 - 3 * E2**2 / 64 - 5 * E2**3 / 256))
    phi1 = (
        mu
        + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu)
        + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu)
        + (151 * e1**3 / 96) * math.sin(6 * mu)
    )
    C1 = ep2 * math.cos(phi1) ** 2
    T1 = math.tan(phi1) ** 2
    N1 = A / math.sqrt(1 - E2 * math.sin(phi1) ** 2)
    R1 = A * (1 - E2) / (1 - E2 * math.sin(phi1) ** 2) ** 1.5
    D = x / (N1 * k0)
    phi = phi1 - (N1 * math.tan(phi1) / R1) * (
        D**2 / 2
        - (5 + 3 * T1 + 10 * C1 - 4 * C1**2 - 9 * ep2) * D**4 / 24
        + (61 + 90 * T1 + 298 * C1 + 45 * T1**2 - 252 * ep2 - 3 * C1**2) * D**6 / 720
    )
    lam = math.radians(9.0) + (
        D
        - (1 + 2 * T1 + C1) * D**3 / 6
        + (5 - 2 * C1 + 28 * T1 - 3 * C1**2 + 8 * ep2 + 24 * T1**2) * D**5 / 120
    ) / math.cos(phi1)
    return round(math.degrees(lam), 6), round(math.degrees(phi), 6)


# EPSG:32198 NAD83 / Quebec Lambert
def make_lcc_inverse():
    phi1 = math.radians(46.0)
    phi2 = math.radians(60.0)
    phi0 = math.radians(44.0)
    lam0 = math.radians(-68.5)

    def m(phi):
        return math.cos(phi) / math.sqrt(1 - E2 * math.sin(phi) ** 2)

    def t(phi):
        s = E * math.sin(phi)
        return math.tan(math.pi / 4 - phi / 2) / ((1 - s) / (1 + s)) ** (E / 2)

    m1, m2 = m(phi1), m(phi2)
    t1, t2, t0 = t(phi1), t(phi2), t(phi0)
    n = (math.log(m1) - math.log(m2)) / (math.log(t1) - math.log(t2))
    F_ = m1 / (n * t1**n)
    rho0 = A * F_ * t0**n

    def inverse(x, y):
        dy = rho0 - y
        rho = math.hypot(x, dy)
        theta = math.atan2(x, dy)
        tt = (rho / (A * F_)) ** (1 / n)
        phi = math.pi / 2 - 2 * math.atan(tt)
        for _ in range(10):
            s = E * math.sin(phi)
            phi = math.pi / 2 - 2 * math.atan(tt * ((1 - s) / (1 + s)) ** (E / 2))
        lam = theta / n + lam0
        return round(math.degrees(lam), 6), round(math.degrees(phi), 6)

    return inverse


lcc_to_wgs84 = make_lcc_inverse()


def read_dbf(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[4:8])[0]
    h = struct.unpack("<H", b[8:10])[0]
    rl = struct.unpack("<H", b[10:12])[0]
    fields = []
    i = 32
    while b[i] != 0x0D:
        name = b[i : i + 11].split(b"\0")[0].decode("latin1")
        ln = b[i + 16]
        fields.append((name, ln))
        i += 32
    rows = []
    for r in range(n):
        rec = b[h + r * rl : h + (r + 1) * rl]
        off = 1
        d = {}
        for name, ln in fields:
            d[name] = rec[off : off + ln].decode("utf-8", "replace").strip()
            off += ln
        rows.append(d)
    return rows


def read_bayern():
    rows = read_dbf("/tmp/bayern/Mountainbikewege/Mountainbikewege.dbf")
    b = open("/tmp/bayern/Mountainbikewege/Mountainbikewege.shp", "rb").read()
    off = 100
    geoms = []
    while off < len(b):
        _num, clen = struct.unpack(">ii", b[off : off + 8])
        off += 8
        rec = b[off : off + clen * 2]
        off += clen * 2
        st = struct.unpack("<i", rec[0:4])[0]
        if st != 3:
            geoms.append([])
            continue
        nparts, npts = struct.unpack("<ii", rec[36:44])
        parts = list(struct.unpack(f"<{nparts}i", rec[44 : 44 + 4 * nparts]))
        pts_off = 44 + 4 * nparts
        coords = []
        for j in range(npts):
            x, y = struct.unpack("<dd", rec[pts_off + 16 * j : pts_off + 16 * j + 16])
            coords.append(utm32n_to_wgs84(x, y))
        segs = []
        for k, start in enumerate(parts):
            end = parts[k + 1] if k + 1 < nparts else npts
            if end - start >= 2:
                segs.append(coords[start:end])
        geoms.append(segs)
    if len(rows) != len(geoms):
        raise SystemExit("Bayern dbf/shp count mismatch")
    groups = {}
    for row, segs in zip(rows, geoms):
        key = row["ID"] or row["Name"]
        if key not in groups:
            groups[key] = {"id": row["ID"], "name": row["Name"], "region": row["Region"], "segments": []}
        groups[key]["segments"].extend(segs)
    # Disambiguate repeated or missing names from the official ID/region fields.
    name_counts = defaultdict(int)
    for g in groups.values():
        name_counts[g["name"]] += 1
    named = []
    for g in groups.values():
        name = g["name"].strip()
        if name_counts[name] > 1:
            name = f"{name} ({g['region']})"
        named.append((g, name))
    mapped_counts = defaultdict(int)
    for _g, name in named:
        mapped_counts[name] += 1
    routes = []
    for g, name in named:
        if mapped_counts[name] > 1:
            name = f"{name} [ID {g['id']}]"
        routes.append(
            {
                "name": name,
                "segments": g["segments"],
                "props": {"id": g["id"], "region": g["region"], "sourceName": g["name"]},
            }
        )
    with open("/tmp/bayern_mtb.json", "w") as f:
        json.dump(routes, f)
    print("bayern groups", len(routes), "segments", sum(len(r["segments"]) for r in routes))


def read_quebec():
    data = json.load(open("/tmp/qc_sentiers.json"))
    groups = {}
    for feat in data["features"]:
        p = feat.get("properties", {})
        users = [str(p.get(k) or "").strip() for k in ("Usager", "Usager_2", "Usager_3", "Usager_4")]
        if not any("montagne" in u.lower() for u in users):
            continue
        names = []
        for k in ("Toponyme1", "Toponyme2", "Toponyme3", "Toponyme4", "Toponyme5", "Toponyme6"):
            nm = str(p.get(k) or "").strip()
            if nm and nm not in names:
                names.append(nm)
        if not names:
            continue
        geom = feat.get("geometry") or {}
        raw_lines = []
        if geom.get("type") == "LineString":
            raw_lines = [geom.get("coordinates") or []]
        elif geom.get("type") == "MultiLineString":
            raw_lines = geom.get("coordinates") or []
        segs = []
        for line in raw_lines:
            seg = [lcc_to_wgs84(c[0], c[1]) for c in line if len(c) >= 2]
            if len(seg) >= 2:
                segs.append(seg)
        if not segs:
            continue
        etab = str(p.get("Nom_etab") or "").strip()
        for nm in names:
            key = (etab, nm)
            if key not in groups:
                groups[key] = {
                    "etab": etab,
                    "rawName": nm,
                    "segments": [],
                    "difficulty": str(p.get("Niv_diff") or "").strip(),
                }
            groups[key]["segments"].extend(segs)
            if not groups[key]["difficulty"]:
                groups[key]["difficulty"] = str(p.get("Niv_diff") or "").strip()
    # Qualify numbers and names shared between parks.
    name_etabs = defaultdict(set)
    for (etab, nm) in groups:
        name_etabs[nm].add(etab)
    routes = []
    for (etab, nm), g in sorted(groups.items()):
        name = nm
        if len(name) < 2 or nm.isdigit() or len(name_etabs[nm]) > 1:
            name = f"{nm} ({etab})"
        routes.append(
            {
                "name": name,
                "segments": g["segments"],
                "props": {
                    "park": etab,
                    "rawName": nm,
                    "difficulty": g["difficulty"],
                },
            }
        )
    with open("/tmp/qc_mtb.json", "w") as f:
        json.dump(routes, f)
    print("quebec routes", len(routes), "segments", sum(len(r["segments"]) for r in routes))


if __name__ == "__main__":
    read_bayern()
    read_quebec()

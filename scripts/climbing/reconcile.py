#!/usr/bin/env python3
"""Conservative matching between OpenBeta areas and OSM climbing features.

Rules, in the order they are applied:

1. The same Mountain Project id is the same place.
2. An identical normalised name within 300 m with compatible kind and parent
   agreement is the same place.
3. An identical name with a 150 m distance, identical kind and some parent
   information is the same place.
4. A score of 0.90 or more within 1 km is a review candidate, never a merge.
5. Otherwise the records stay separate.

There is no universal distance threshold. Two crags 80 m apart can be different
crags, and one crag can appear 900 m apart in two datasets. Distance is one
signal, not the decision.
"""

from __future__ import annotations

from rapidfuzz import fuzz

from .common import haversine_m, name_key, now

AUTO_METHODS = {"mp_id", "exact_name_parent", "exact_name_kind"}


def _kind_score(a: str, b: str) -> float:
    if a == b:
        return 1.0
    if {a, b} <= {"crag", "area"}:
        return 0.85
    if {a, b} <= {"crag", "boulder"}:
        return 0.4
    return 0.0


def _parent_score(a: dict, b: dict) -> float:
    left = (a.get("parent_name") or "").strip().lower()
    right = (b.get("parent_name") or "").strip().lower()
    if left and right:
        return 1.0 if left == right else 0.0
    return 0.5


def _discipline_overlap(a: dict, b: dict) -> float:
    left = set(a.get("disciplines") or {})
    right = set(b.get("disciplines") or {})
    if not left or not right:
        return 0.5
    return 1.0 if left & right else 0.0


def score_pair(osm: dict, openbeta: dict) -> tuple[float, dict]:
    distance = haversine_m((osm["lon"], osm["lat"]), (openbeta["lon"], openbeta["lat"]))
    name = fuzz.token_set_ratio(osm["name_norm"], openbeta["name_norm"]) / 100.0
    dist = 1.0 if distance <= 100 else max(0.0, 1.0 - (distance - 100) / 1900.0)
    parent = _parent_score(osm, openbeta)
    kind = _kind_score(osm["kind"], openbeta["kind"])
    discipline = _discipline_overlap(osm, openbeta)
    score = 0.45 * name + 0.30 * dist + 0.15 * parent + 0.08 * kind + 0.02 * discipline
    return score, {
        "distance_m": round(distance, 1),
        "name": round(name, 4),
        "distance": round(dist, 4),
        "parent": parent,
        "kind": kind,
        "discipline": discipline,
    }


def decide(osm: dict, openbeta: dict, score: float, parts: dict) -> tuple[str, str, float]:
    """Return (decision, method, confidence). Decision is auto|review|separate."""
    if osm.get("mp_id") and openbeta.get("mp_id") and osm["mp_id"] == openbeta["mp_id"]:
        return "auto", "mp_id", 0.99
    exact = osm["name_norm"] == openbeta["name_norm"]
    distance = parts["distance_m"]
    if (
        exact
        and distance <= 300
        and parts["kind"] >= 0.85
        and parts["parent"] >= 0.5
    ):
        return "auto", "exact_name_parent", 0.95
    if exact and distance <= 150 and parts["kind"] == 1.0 and parts["parent"] >= 0.5:
        return "auto", "exact_name_kind", 0.93
    if score >= 0.90 and distance <= 1000:
        return "review", "score_review", round(score, 4)
    return "separate", "score_below_threshold", round(score, 4)


def _grid_key(lat: float, lon: float, size: float = 0.05) -> tuple[int, int]:
    return int(lat // size), int(lon // size)


def match(osm_records: list[dict], openbeta_records: list[dict]) -> tuple[dict, list[dict], dict]:
    """Greedy one-to-one matching, best score first.

    Returns (auto matches keyed by OSM uid, every considered candidate, summary).
    """
    openbeta_by_name = {}
    openbeta_by_grid = {}
    openbeta_by_id = {}
    for area in openbeta_records:
        openbeta_by_id[area["source_uid"]] = area
        if area.get("name_norm"):
            openbeta_by_name.setdefault((area.get("country"), area["name_norm"]), []).append(area)
        lat, lon = area.get("lat"), area.get("lon")
        if lat is not None and lon is not None:
            openbeta_by_grid.setdefault(_grid_key(lat, lon), []).append(area)

    candidates = []
    considered = 0
    for osm in osm_records:
        if not osm.get("name_norm"):
            continue
        pool = {}
        for area in openbeta_by_name.get((osm.get("country"), osm["name_norm"]), []):
            pool[area["source_uid"]] = area
        lat, lon = osm.get("lat"), osm.get("lon")
        if lat is not None and lon is not None:
            gy, gx = _grid_key(lat, lon)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for area in openbeta_by_grid.get((gy + dy, gx + dx), []):
                        if area.get("country") and osm.get("country") and area["country"] != osm["country"]:
                            continue
                        pool[area["source_uid"]] = area
        # A same-name area just outside the 5 km grid still gets a look, because
        # a mislocated OSM node is common and the name is the strong signal.
        for area in openbeta_by_name.get((osm.get("country"), osm["name_norm"]), []):
            pool[area["source_uid"]] = area

        for area in pool.values():
            if area.get("lat") is None or osm.get("lat") is None:
                continue
            distance = haversine_m((osm["lon"], osm["lat"]), (area["lon"], area["lat"]))
            if distance > 2000 and not (
                osm.get("mp_id") and area.get("mp_id") and osm["mp_id"] == area["mp_id"]
            ):
                continue
            considered += 1
            score, parts = score_pair(osm, area)
            decision, method, confidence = decide(osm, area, score, parts)
            if decision == "separate" and method == "score_below_threshold" and score < 0.80:
                continue
            candidates.append(
                {
                    "a_key": f"osm_climbing:{osm['source_uid']}",
                    "b_key": f"openbeta:{area['source_uid']}",
                    "osm_uid": osm["source_uid"],
                    "openbeta_uid": area["source_uid"],
                    "score": round(score, 4),
                    "method": method,
                    "decision": decision,
                    "confidence": confidence,
                    "reasons": parts,
                    "osm_name": osm["name"],
                    "openbeta_name": area["name"],
                    "country": osm.get("country") or area.get("country"),
                }
            )

    candidates.sort(key=lambda row: (row["decision"] != "auto", -row["score"], row["a_key"]))
    used_osm = {}
    used_openbeta = set()
    for row in candidates:
        if row["decision"] != "auto":
            continue
        if row["osm_uid"] in used_osm or row["openbeta_uid"] in used_openbeta:
            continue
        used_osm[row["osm_uid"]] = row
        used_openbeta.add(row["openbeta_uid"])

    decisions = {"auto": 0, "review": 0, "separate": 0}
    for row in candidates:
        if row["decision"] == "auto" and used_osm.get(row["osm_uid"]) is not row:
            row["decision"] = "review"
            row["method"] = "conflict_one_to_one"
        decisions[row["decision"]] += 1

    summary = {
        "openbetaAreas": len(openbeta_records),
        "osmFeatures": len(osm_records),
        "candidatesConsidered": considered,
        "autoLinked": len(used_osm),
        "review": decisions["review"],
        "separate": decisions["separate"],
        "updatedAt": now(),
    }
    return used_osm, candidates, summary

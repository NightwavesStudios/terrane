#!/usr/bin/env python3
"""What counts as a via ferrata, and what a source actually states.

A record must represent an actual established route for protected climbing with
fixed safety equipment. An OSM tag is evidence. A name is not evidence: a path
called "Klettersteig" without a ferrata tag stays out of the catalogue.

Nothing here infers a value. Every function reads a tag and returns what that
tag says, plus the basis string that proves it.
"""

from __future__ import annotations

from .common import (
    MEDIUM_BASIS,
    STRONG_BASIS,
    parse_duration_min,
    parse_length_m,
    truthy,
)

INDOOR_LEISURE = {"sports_centre", "fitness_centre", "sports_hall", "climbing_gym"}
LIFECYCLE_PREFIXES = ("abandoned:", "disused:", "was:", "razed:", "destroyed:")
FERRATA_NAME_WORDS = (
    "via ferrata",
    "klettersteig",
    "via attrezzata",
    "vía ferrata",
    "via cordata",
    "sentier câblé",
    "parcours câblé",
    "ferrata",
    "kletterstieg",
    "via ferrata",
)


def _tags(tags) -> dict:
    return {str(k): str(v) for k, v in (tags or {}).items()}


def evidence_of(tags) -> list:
    """Every basis in the tags that says this is protected climbing."""
    tags = _tags(tags)
    found = []
    if (tags.get("highway") or "").lower() == "via_ferrata":
        found.append("osm:highway=via_ferrata")
    if (tags.get("route") or "").lower() == "via_ferrata":
        found.append("osm:route=via_ferrata")
    if truthy(tags.get("via_ferrata")):
        found.append("osm:via_ferrata")
    sport = (tags.get("sport") or "").lower()
    if "via_ferrata" in sport.split(";"):
        found.append("osm:sport=via_ferrata")
    if tags.get("via_ferrata_scale"):
        found.append("osm:via_ferrata_scale")
    if (tags.get("climbing") or "").lower() == "route":
        found.append("osm:climbing=route")
    return found


def has_strong_evidence(tags) -> bool:
    return any(basis in STRONG_BASIS for basis in evidence_of(tags))


def has_evidence(tags) -> bool:
    return any(
        basis in STRONG_BASIS or basis in MEDIUM_BASIS for basis in evidence_of(tags)
    )


def name_mentions_ferrata(name: str) -> bool:
    text = " ".join(str(name or "").lower().split())
    return any(word in text for word in FERRATA_NAME_WORDS)


def reject_reason(tags, name: str = "") -> str:
    """Return a short reason to keep the row out of the catalogue, or ''."""
    tags = _tags(tags)
    lowered = {key.lower(): value.lower() for key, value in tags.items()}

    if lowered.get("indoor") in {"yes", "true"}:
        return "indoor"
    if lowered.get("building"):
        return "indoor"
    if lowered.get("leisure") in INDOOR_LEISURE:
        return "indoor"
    if lowered.get("location") in {"indoor", "underground"}:
        return "indoor"

    if lowered.get("attraction") in {"zipline", "ropes_course", "high_ropes_course"}:
        return "zipline_or_ropes_course"
    if lowered.get("aerialway") == "zip_line":
        return "zipline_or_ropes_course"
    if "zipline" in lowered.get("sport", "") or "ropes" in lowered.get("sport", ""):
        return "zipline_or_ropes_course"

    for key in tags:
        if key.lower().startswith(LIFECYCLE_PREFIXES):
            return "abandoned_or_disused"
    if lowered.get("highway") in {"abandoned", "disused", "construction", "proposed"}:
        return "abandoned_or_disused"
    if lowered.get("route") in {"abandoned", "disused", "construction", "proposed"}:
        return "abandoned_or_disused"
    if lowered.get("construction") or lowered.get("proposed"):
        return "abandoned_or_disused"

    if lowered.get("via_ferrata") in {"no", "none", "false"}:
        return "source_says_not_a_ferrata"

    if not has_evidence(tags):
        return "no_ferrata_evidence"

    # A cable on an ordinary path is not a ferrata. A scale tag on that path is
    # the mapper stating the route is protected, so that case is accepted.
    if (
        lowered.get("highway") == "path"
        and truthy(lowered.get("cable"))
        and not tags.get("via_ferrata_scale")
        and not name_mentions_ferrata(name)
    ):
        return "cable_on_path"
    if (
        lowered.get("highway") == "path"
        and not tags.get("via_ferrata_scale")
        and not truthy(tags.get("via_ferrata"))
        and not name_mentions_ferrata(name)
    ):
        return "plain_path"
    return ""


def grade_of(tags):
    tags = _tags(tags)
    raw = (tags.get("via_ferrata_scale") or "").strip()
    if not raw:
        return None
    return {"raw": raw, "system": "via_ferrata_scale"}


def features_of(tags) -> list:
    """Fixed equipment the mapper recorded. No tag, no feature."""
    tags = _tags(tags)
    found = []
    if truthy(tags.get("bridge")):
        found.append("bridge")
    if truthy(tags.get("tunnel")):
        found.append("tunnel")
    if truthy(tags.get("ladder")):
        found.append("ladder")
    if truthy(tags.get("zipline")) or truthy(tags.get("tyrolean")):
        found.append("zipline")
    if truthy(tags.get("rungs")) or truthy(tags.get("stemples")):
        found.append("rungs")
    if truthy(tags.get("steps")) or (tags.get("highway") or "").lower() == "steps":
        found.append("steps")
    return sorted(set(found))


def _put(attributes: dict, key: str, value, basis: str, unit: str = "") -> None:
    if key in attributes or value is None or value == "":
        return
    attributes[key] = {"value": value, "basis": basis, "unit": unit}


def attributes_of(tags) -> dict:
    """Read only the fields a source states, each with its basis."""
    tags = _tags(tags)
    attributes = {}

    grade = grade_of(tags)
    if grade:
        _put(attributes, "gradeRaw", grade["raw"], "osm:via_ferrata_scale")
        _put(attributes, "gradeSystem", grade["system"], "osm:via_ferrata_scale")

    length = parse_length_m(tags.get("length"))
    if length:
        _put(attributes, "lengthM", length, "osm:length", "m")

    equipped = parse_length_m(tags.get("via_ferrata:length"))
    if equipped:
        _put(attributes, "equippedLengthM", equipped, "osm:via_ferrata:length", "m")

    gain = parse_length_m(tags.get("elevation_gain"))
    if gain:
        _put(attributes, "elevationGainM", gain, "osm:elevation_gain", "m")

    duration = parse_duration_min(tags.get("duration"))
    if duration:
        _put(attributes, "durationMin", duration, "osm:duration", "min")

    approach = parse_duration_min(tags.get("via_ferrata:approach"))
    if approach:
        _put(attributes, "approachMin", approach, "osm:via_ferrata:approach", "min")

    for key, field in (
        ("access", "access"),
        ("seasonal", "season"),
        ("opening_hours", "openingHours"),
        ("operator", "operator"),
        ("fee", "fee"),
        ("via_ferrata:descent", "descent"),
        ("construction", "construction"),
    ):
        value = (tags.get(key) or "").strip()
        if value:
            _put(attributes, field, value, f"osm:{key}")

    return attributes


def website_of(tags) -> str:
    tags = _tags(tags)
    for key in ("website", "contact:website", "url"):
        value = (tags.get(key) or "").strip()
        if value.startswith("http://") or value.startswith("https://"):
            return value
    return ""


def description_of(tags) -> str:
    tags = _tags(tags)
    text = (tags.get("description") or "").strip()
    return text if len(text) >= 20 else ""

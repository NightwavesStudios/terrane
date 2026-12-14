#!/usr/bin/env python3
"""Report the surf-spot elements in an OpenStreetMap extract.

This is the discovery step for the surfing pilot. It changes nothing: it
counts the elements tagged `sport=surfing`, the kinds of feature they are, the
tags they carry and the names that would be culled, so the cull rules can be
checked against the real data instead of an assumption.

Everything comes from OpenStreetMap under the ODbL 1.0. The extract itself is
not committed: it is a 400 MB working file.

Usage:
  python3 scripts/surfing/extract_osm.py /path/to/portugal.osm.pbf
"""
from __future__ import annotations

import collections
import json
import sys

import osmium

from import_osm import BUSINESS_KEYS, BUSINESS_WORDS, PLACEHOLDER_NAMES, name_key


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: extract_osm.py /path/to/extract.osm.pbf", file=sys.stderr)
        return 2
    path = sys.argv[1]

    by_type: collections.Counter = collections.Counter()
    tags: collections.Counter = collections.Counter()
    names: list[tuple[str, str, dict]] = []
    for obj in osmium.FileProcessor(path).with_filter(
        osmium.filter.TagFilter(("sport", "surfing"))
    ):
        kind = obj.__class__.__name__
        by_type[kind] += 1
        for key in obj.tags:
            tags[key] += 1
        if kind == "Node" and obj.tags.get("name"):
            names.append((kind, obj.tags.get("name"), dict(obj.tags)))

    culled = []
    for _, name, element_tags in names:
        lowered = name.lower()
        if name_key(name) in PLACEHOLDER_NAMES:
            culled.append(f"{name} (placeholder)")
        elif any(key in element_tags for key in BUSINESS_KEYS):
            culled.append(f"{name} (business tag)")
        elif any(word in lowered for word in BUSINESS_WORDS):
            culled.append(f"{name} (business name)")

    print(f"file            {path}")
    print(f"surf elements   {sum(by_type.values())}")
    print(f"  by type       {dict(by_type)}")
    print(f"  named nodes   {len(names)}")
    print(f"  would cull    {len(culled)}")
    print(f"  would keep    {len(names) - len(culled)}")
    print("tags             " + json.dumps(tags.most_common(20)))
    print("culled names     " + json.dumps(culled[:30], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Report whether an OpenStreetMap extract has a node with each given name.

The official tourism pages name breaks we hold no point for. This script answers
one question for each name: does the extract hold a node with that name, on any
tag? It never invents a point and never writes a record; it prints the answer and
the node id so a later run can decide what to do.

Usage:
  python3 scripts/surfing/name_check.py /tmp/osm/portugal.osm.pbf "Nazaré" "Coxos"
"""
from __future__ import annotations

import sys
import unicodedata

import osmium


def key(value: str) -> str:
    text = unicodedata.normalize("NFKD", value)
    text = "".join(char for char in text if not unicodedata.combining(char))
    return " ".join("".join(c if c.isalnum() else " " for c in text.lower()).split())


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: name_check.py <extract.osm.pbf> <name> [name ...]", file=sys.stderr)
        return 2
    path = sys.argv[1]
    wanted = {key(name): name for name in sys.argv[2:]}
    hits: dict[str, list[tuple[int, str, str]]] = {name: [] for name in wanted.values()}
    for obj in osmium.FileProcessor(path).with_filter(osmium.filter.EntityFilter(osmium.osm.NODE)):
        tags = dict(obj.tags)
        if not tags:
            continue
        for value in tags.values():
            found = wanted.get(key(value))
            if found is not None and obj.location.valid():
                hits[found].append((obj.id, tags.get("name", value), tags.get("sport", "")))
    for name in wanted.values():
        rows = hits[name]
        if rows:
            print(f"{name}: yes, {len(rows)} node(s); first {rows[0][0]} ({rows[0][2] or 'no sport tag'})")
        else:
            print(f"{name}: no node")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

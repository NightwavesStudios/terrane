#!/usr/bin/env python3
"""Check that an OSM extract opens and parses as a valid PBF file.

Used by the crawl for extracts under the 1 MB size guard: a small country
extract is accepted only when its size equals the size Geofabrik publishes and
this script reads every object in it without an error.

Usage:
  python3 scripts/biking/check-extract.py .cache/biking/crawl/nauru.osm.pbf

Exit status 0 means the file opened and parsed to the end; any other status
means it is unreadable, truncated or corrupt.
"""
import sys

import osmium


class Counter(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes = 0
        self.ways = 0
        self.relations = 0

    def node(self, n):
        self.nodes += 1

    def way(self, w):
        self.ways += 1

    def relation(self, r):
        self.relations += 1


def main():
    if len(sys.argv) != 2:
        print("usage: check-extract.py <extract.osm.pbf>", file=sys.stderr)
        return 2
    handler = Counter()
    try:
        handler.apply_file(sys.argv[1])
    except Exception as error:  # osmium raises RuntimeError on a broken PBF
        print(f"invalid extract: {error}", file=sys.stderr)
        return 1
    if handler.nodes + handler.ways + handler.relations == 0:
        print("invalid extract: no objects parsed", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

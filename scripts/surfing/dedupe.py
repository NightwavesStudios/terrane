#!/usr/bin/env python3
"""Drop a break that two worksheets publish from the same OSM node.

One node is one break. When the ledger tests a broad region and a small region
from the same extract, the small region owns the node and the broad region must
not repeat it: `bali` and `indonesia-rest` both published Batu Balong, and the
build stopped with "Duplicate osm:node".

This pass walks the worksheets in ledger order, keeps the first owner of each
node, and removes the repeats from the later ones. Ledger counts follow.

Usage:
  python3 scripts/surfing/dedupe.py           # report only
  python3 scripts/surfing/dedupe.py --write   # rewrite worksheets and ledger
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))

import recull as heal  # noqa: E402  (shares the thin-region wording)

ROOT = pathlib.Path(__file__).resolve().parents[2]
RECORDS = ROOT / "data" / "surfing" / "records"
QUEUE = ROOT / "data" / "surfing" / "queue.json"


def main() -> int:
    write = "--write" in sys.argv
    ledger = json.loads(QUEUE.read_text())
    by_id = {region["id"]: region for region in ledger["regions"]}
    owner: dict[tuple[str, int], str] = {}
    removed_total = 0
    for region in ledger["regions"]:
        path = RECORDS / f"{region['id']}.json"
        if not path.exists():
            continue
        sheet = json.loads(path.read_text())
        kept = []
        repeats = []
        for entry in sheet.get("breaks", []):
            key = (entry["osm"]["type"], int(entry["osm"]["id"]))
            if key in owner:
                repeats.append((entry["name"], owner[key]))
            else:
                owner[key] = region["id"]
                kept.append(entry)
        if not repeats:
            continue
        removed_total += len(repeats)
        print(f"{region['id']}: drop " + "; ".join(f"{name} (already in {other})" for name, other in repeats))
        if not write:
            continue
        sheet["breaks"] = kept
        audit = sheet["audit"]
        audit["published"] = len(kept)
        reason = "already published in a smaller region"
        audit["culled"][reason] = audit["culled"].get(reason, 0) + len(repeats)
        path.write_text(json.dumps(sheet, indent=1, ensure_ascii=False) + "\n")
        region.setdefault("counts", {})["published"] = len(kept)
        region["thin"] = len(kept) < 3
        region["reason"] = heal.thin_reason(audit) if len(kept) < 3 else None
    if write:
        QUEUE.write_text(json.dumps(ledger, indent=1, ensure_ascii=False) + "\n")
    print(f"removed {removed_total} repeat(s)" + ("" if write else " (dry run)"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

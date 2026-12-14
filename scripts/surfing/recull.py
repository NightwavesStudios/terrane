#!/usr/bin/env python3
"""Re-apply the name cull to worksheets that are already on disk.

The cull rules grow as the crawl meets new data: a name such as "Eoletto Kite &
Windsurf, Lodging" is a business, not a break. Re-downloading a two gigabyte
extract to drop one name wastes a batch, so this pass runs the same
`name_cull_reason` the runner uses over every worksheet, removes the breaks it
rejects, and writes the counts back to the ledger.

Usage:
  python3 scripts/surfing/recull.py            # report only
  python3 scripts/surfing/recull.py --write     # rewrite worksheets and ledger
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))

import import_osm as surf  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RECORDS = ROOT / "data" / "surfing" / "records"
QUEUE = ROOT / "data" / "surfing" / "queue.json"


def thin_reason(audit: dict) -> str:
    published = audit["published"]
    culled = ", ".join(f"{name} ({count})" for name, count in list(audit["culled"].items())[:3])
    return (
        f"Tested: {published} clean break{'s' if published != 1 else ''} from "
        f"{audit['inRegion']} node{'s' if audit['inRegion'] != 1 else ''} in region."
        + (f" Culled: {culled}." if culled else "")
        + " Too thin to publish; do not retry."
    )


def main() -> int:
    write = "--write" in sys.argv
    ledger = json.loads(QUEUE.read_text())
    by_id = {region["id"]: region for region in ledger["regions"]}
    removed_total = 0
    for path in sorted(RECORDS.glob("*.json")):
        sheet = json.loads(path.read_text())
        removed = []
        kept = []
        for entry in sheet.get("breaks", []):
            reason = surf.name_cull_reason(entry["name"])
            if reason:
                removed.append((entry["name"], reason))
            else:
                kept.append(entry)
        if not removed:
            continue
        removed_total += len(removed)
        print(f"{sheet['regionId']}: drop " + "; ".join(f"{name} ({reason})" for name, reason in removed))
        if not write:
            continue
        sheet["breaks"] = kept
        audit = sheet["audit"]
        audit["published"] = len(kept)
        audit["culled"]["name cull after review"] = audit["culled"].get("name cull after review", 0) + len(removed)
        path.write_text(json.dumps(sheet, indent=1, ensure_ascii=False) + "\n")
        region = by_id.get(sheet["regionId"])
        if region is not None:
            region.setdefault("counts", {})["published"] = len(kept)
            region["thin"] = len(kept) < 3
            region["reason"] = thin_reason(audit) if len(kept) < 3 else None
    if write:
        QUEUE.write_text(json.dumps(ledger, indent=1, ensure_ascii=False) + "\n")
    print(f"removed {removed_total} break(s)" + ("" if write else " (dry run)"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

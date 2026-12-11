#!/usr/bin/env python3
"""Via ferrata pipeline entry point.

    python3 scripts/ferrata/run.py all
    python3 scripts/ferrata/run.py osm --only europe/andorra,europe/slovenia --limit 3
    python3 scripts/ferrata/run.py osm                  # the yield order, resumable
    python3 scripts/ferrata/run.py sat                  # the committed SAT list
    python3 scripts/ferrata/run.py build                # canonical + verify + export

Stages are independent and idempotent. `osm` is resumable: a parsed extract is
never downloaded again unless `--refresh` or `--force` is set.
"""

from __future__ import annotations

import argparse
import os
import sys

# Allow both `python3 scripts/ferrata/run.py` and `python3 -m ferrata.run`.
if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "ferrata"

from . import assemble, export, fold, osm, report, sat, verify  # noqa: E402
from .common import DB_PATH, OSM_RAW, OUT_DIR, REPORTS, ensure_dirs, read_json  # noqa: E402


def stage_baseline() -> dict:
    return report.write_baseline()


def stage_osm(
    only: list = None,
    region: str = None,
    limit: int = None,
    refresh: bool = False,
    force: bool = False,
) -> dict:
    summary = osm.harvest(
        only=only, region=region, limit=limit, refresh=refresh, force=force
    )
    print(f"osm: {summary}", flush=True)
    return summary


def stage_sat() -> dict:
    return sat.stage()


def stage_build() -> dict:
    ensure_dirs(REPORTS)
    # Measure the ledger before the export, so meta, coverage.md and coverage.json
    # all state the same parsed/skipped/failed/pending counts.
    osm_summary = osm.refresh_summary()
    build_summary = assemble.build()
    print(f"canonical: {build_summary}", flush=True)

    connection = assemble._connect(DB_PATH)
    verification = verify.verify(connection)
    meta = export.export(connection, verification)
    # The canonical build joins two sections only when they touch and the names
    # agree. The fold pass takes the certain duplicates the build leaves behind:
    # one name on two rows, and a row that lies on another row's line.
    fold.apply()
    meta = read_json(os.path.join(OUT_DIR, "meta.json"), meta)
    osm_summary = osm.refresh_summary()
    markdown = export.coverage_markdown(meta, build_summary, osm_summary)
    with open(os.path.join(REPORTS, "coverage.md"), "w", encoding="utf-8") as handle:
        handle.write(markdown)
    report.write_source_manifests(osm_summary, meta)
    connection.close()

    print(
        f"export: {meta['published']:,} published of {meta['discovered']:,} discovered; "
        f"{meta['verification']}",
        flush=True,
    )
    return meta


def main(argv: list = None) -> int:
    parser = argparse.ArgumentParser(description="Terrane via ferrata route pipeline")
    parser.add_argument(
        "stage",
        choices=("all", "baseline", "osm", "sat", "build", "fold"),
        help="stage to run",
    )
    parser.add_argument("--only", help="comma-separated Geofabrik extract ids")
    parser.add_argument("--region", help="Geofabrik region, e.g. europe")
    parser.add_argument("--limit", type=int, help="stop after N extracts (calibration)")
    parser.add_argument("--refresh", action="store_true", help="re-fetch cached extracts")
    parser.add_argument("--force", action="store_true", help="re-parse extracts already done")
    parser.add_argument("--dry-run", action="store_true", help="plan the fold pass, write nothing")
    args = parser.parse_args(argv)

    only = [part.strip() for part in (args.only or "").split(",") if part.strip()] or None
    if args.stage == "baseline":
        print(stage_baseline())
    elif args.stage == "osm":
        stage_osm(
            only=only,
            region=args.region,
            limit=args.limit,
            refresh=args.refresh,
            force=args.force,
        )
    elif args.stage == "sat":
        print(stage_sat())
    elif args.stage == "build":
        stage_build()
    elif args.stage == "fold":
        fold.apply(dry_run=args.dry_run)
    else:
        stage_baseline()
        stage_sat()
        stage_osm(
            only=only,
            region=args.region,
            limit=args.limit,
            refresh=args.refresh,
            force=args.force,
        )
        stage_build()
    return 0


if __name__ == "__main__":
    sys.exit(main())

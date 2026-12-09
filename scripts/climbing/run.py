#!/usr/bin/env python3
"""Climbing pipeline entry point.

    python3 scripts/climbing/run.py all
    python3 scripts/climbing/run.py openbeta --refresh
    python3 scripts/climbing/run.py osm --only europe/andorra,europe/switzerland --limit 3
    python3 scripts/climbing/run.py osm                 # the world, resumable
    python3 scripts/climbing/run.py build               # canonical + verify + export

Stages are independent and idempotent. `osm` is resumable: a parsed extract is
never downloaded again unless `--refresh` or `--force` is set.
"""

from __future__ import annotations

import argparse
import os
import sys

# Allow both `python3 scripts/climbing/run.py` and `python3 -m climbing.run`.
if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "climbing"

from . import canonical, openbeta, osm, report, verify_export  # noqa: E402
from .common import OPENBETA_RAW, OSM_RAW, REPORTS, ensure_dirs, now, read_json, write_json

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def _repository_climbing_rows() -> int:
    """Count climbing rows already committed to Terrane, if any."""
    import json

    total = 0
    out_dir = os.path.join(ROOT, "src", "data", "climbing")
    for name in os.listdir(out_dir) if os.path.isdir(out_dir) else []:
        if not name.endswith(".json"):
            continue
        try:
            payload = json.load(open(os.path.join(out_dir, name), encoding="utf-8"))
        except ValueError:
            continue
        if isinstance(payload, dict):
            total += len(payload.get("areas") or [])
    return total


def stage_baseline() -> dict:
    return report.write_baseline(_repository_climbing_rows())


def stage_openbeta(refresh: bool = False) -> dict:
    ensure_dirs(OPENBETA_RAW)
    meta = openbeta.fetch_pages(refresh=refresh)
    crosscheck = openbeta.fetch_parquet_crosscheck(refresh=refresh)
    print(
        f"openbeta: {meta.get('areas', 0):,} areas in {meta.get('pages', 0)} pages; "
        f"parquet cross-check {crosscheck.get('status')} "
        f"({crosscheck.get('climbs', 0):,} climbs)",
        flush=True,
    )
    return meta


def stage_osm(
    only: list[str] | None = None,
    region: str | None = None,
    limit: int | None = None,
    refresh: bool = False,
    force: bool = False,
) -> dict:
    summary = osm.harvest(
        only=only, region=region, limit=limit, refresh=refresh, force=force
    )
    print(f"osm: {summary}", flush=True)
    return summary


def stage_build() -> dict:
    ensure_dirs(REPORTS)
    summary = canonical.build()
    print(f"canonical: {json_summary(summary)}", flush=True)
    verification = verify_export.verify(canonical._connect())
    connection = canonical._connect()
    meta = verify_export.export(connection, verification)
    osm_summary = osm.refresh_summary()
    openbeta_meta = read_json(os.path.join(OPENBETA_RAW, "areas.meta.json"), {}) or {}
    markdown = verify_export.coverage_markdown(
        meta, summary["match"], osm_summary, openbeta_meta
    )
    with open(os.path.join(REPORTS, "coverage.md"), "w", encoding="utf-8") as handle:
        handle.write(markdown)
    connection.close()
    report.write_source_manifests()
    print(
        f"export: {meta['published']:,} published of {meta['discovered']:,} discovered; "
        f"{meta['verification']}",
        flush=True,
    )
    return meta


def json_summary(value: dict) -> str:
    keep = {key: value[key] for key in ("entities", "openbetaAreas", "osmFeatures", "osmAbsorbed", "unresolvedHierarchy") if key in value}
    return str(keep)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Terrane climbing hierarchy pipeline")
    parser.add_argument(
        "stage",
        choices=("all", "baseline", "openbeta", "osm", "build"),
        help="stage to run",
    )
    parser.add_argument("--only", help="comma-separated Geofabrik extract ids")
    parser.add_argument("--region", help="Geofabrik region, e.g. europe")
    parser.add_argument("--limit", type=int, help="stop after N extracts (calibration)")
    parser.add_argument("--refresh", action="store_true", help="re-fetch cached pages and extracts")
    parser.add_argument("--force", action="store_true", help="re-parse extracts already done")
    args = parser.parse_args(argv)

    only = [part.strip() for part in (args.only or "").split(",") if part.strip()] or None
    if args.stage == "baseline":
        print(stage_baseline())
    elif args.stage == "openbeta":
        stage_openbeta(refresh=args.refresh)
    elif args.stage == "osm":
        stage_osm(only=only, region=args.region, limit=args.limit, refresh=args.refresh, force=args.force)
    elif args.stage == "build":
        stage_build()
    else:
        stage_baseline()
        stage_openbeta(refresh=args.refresh)
        stage_osm(only=only, region=args.region, limit=args.limit, refresh=args.refresh, force=args.force)
        stage_build()
    return 0


if __name__ == "__main__":
    sys.exit(main())

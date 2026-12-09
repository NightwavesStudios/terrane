#!/usr/bin/env python3
"""Alpine pipeline entry point.

    python3 scripts/alpine/run.py all
    python3 scripts/alpine/run.py audit          # existing Terrane summit audit
    python3 scripts/alpine/run.py wikidata       # global candidate base (CC0)
    python3 scripts/alpine/run.py openbeta       # cached areas + alpine routes
    python3 scripts/alpine/run.py osm --only europe/andorra   # deferred, opt-in
    python3 scripts/alpine/run.py build          # score, verify, export, report

Stages are independent and idempotent. `wikidata` is resumable per cached page.
`osm` is deliberately not part of `all`: it downloads world extracts and must
not run beside the climbing harvest unless it is asked for.
"""

from __future__ import annotations

import argparse
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "alpine"

from . import audit, canonical, openbeta, osm, verify_export, wikidata  # noqa: E402
from .common import LOGS, ensure_dirs, now, write_json  # noqa: E402


def _run(stage: str, function, *args, **kwargs):
    ensure_dirs(LOGS)
    started = now()
    print(f"alpine {stage}: start {started}", flush=True)
    result = function(*args, **kwargs)
    write_json(
        os.path.join(LOGS, f"{stage}-last.json"),
        {"stage": stage, "startedAt": started, "finishedAt": now(), "result": result},
    )
    return result


def stage_audit() -> dict:
    return _run("audit", audit.write_baseline)


def stage_wikidata(refresh: bool = False) -> dict:
    totals = {}
    for kind in ("base", "country", "range", "sitelink", "first", "glacier"):
        totals[kind] = wikidata.fetch(kind, refresh=refresh)
    return totals


def stage_openbeta() -> dict:
    return _run("openbeta", openbeta.run)


def stage_osm(only, region, limit, refresh) -> dict:
    return _run("osm", osm.harvest, only=only, region=region, limit=limit, refresh=refresh)


def stage_build() -> dict:
    summary = _run("canonical", canonical.build)
    print(f"alpine canonical: {summary}", flush=True)
    connection = verify_export.connect()
    try:
        meta = verify_export.export(connection)
        reports = verify_export.write_reports(connection, meta)
    finally:
        connection.close()
    summary["published"] = meta["published"]
    summary["routesPublished"] = meta["routesPublished"]
    summary["reports"] = reports
    write_json(os.path.join(LOGS, "build-last.json"), summary)
    print(
        f"alpine export: {meta['published']:,} published of {meta['candidates']:,} candidates; "
        f"{meta['routesPublished']:,} routes",
        flush=True,
    )
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Terrane alpine dataset pipeline")
    parser.add_argument(
        "stage",
        choices=("all", "audit", "wikidata", "openbeta", "osm", "build"),
        help="stage to run",
    )
    parser.add_argument("--only", help="comma-separated Geofabrik extract ids")
    parser.add_argument("--region", help="Geofabrik region, for example europe")
    parser.add_argument("--limit", type=int, help="stop after N extracts (calibration)")
    parser.add_argument("--refresh", action="store_true", help="re-fetch cached pages")
    args = parser.parse_args(argv)

    only = [part.strip() for part in (args.only or "").split(",") if part.strip()] or None
    if args.stage == "audit":
        stage_audit()
    elif args.stage == "wikidata":
        stage_wikidata(refresh=args.refresh)
    elif args.stage == "openbeta":
        stage_openbeta()
    elif args.stage == "osm":
        stage_osm(only, args.region, args.limit, args.refresh)
    elif args.stage == "build":
        stage_build()
    else:
        stage_audit()
        stage_wikidata(refresh=args.refresh)
        stage_openbeta()
        stage_build()
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""OpenBeta area hierarchy.

The published Parquet export is route-level and has no area table, so the tree
comes from the live GraphQL API. The Parquet file is still downloaded and read
with DuckDB, but only as an independent count cross-check: it never supplies an
area record.

Every page is cached before it is parsed, so a re-run is free and an API change
cannot silently rewrite the baseline.
"""

from __future__ import annotations

import os
import time
from concurrent.futures import ThreadPoolExecutor

from .common import (
    OPENBETA_RAW,
    download,
    ensure_dirs,
    graphql,
    http_bytes,
    now,
    read_json,
    write_json,
    write_jsonl,
)

PAGE = 500
ROUND = 12
WORKERS = 6
MAX_PAGES = 400

AREA_QUERY = """
query Areas($limit: Int!, $offset: Int!) {
  areas(limit: $limit, offset: $offset) {
    uuid
    area_name
    pathTokens
    totalClimbs
    metadata { lat lng mp_id leaf isDestination isBoulder }
    content { description areaLocation }
    aggregate {
      byDiscipline {
        trad { total }
        sport { total }
        bouldering { total }
        deepwatersolo { total }
        alpine { total }
        snow { total }
        ice { total }
        mixed { total }
        aid { total }
        tr { total }
      }
    }
  }
}
"""

STATS_QUERY = "{ stats { totalClimbs totalCrags } }"

RELEASES_URL = "https://api.github.com/repos/OpenBeta/parquet-exporter/releases/latest"


def _page_path(offset: int) -> str:
    return os.path.join(OPENBETA_RAW, "pages", f"offset-{offset:06d}.json")


def fetch_pages(refresh: bool = False) -> dict:
    """Walk every area page and write one raw NDJSON row file.

    The API is paginated by offset with no stable cursor. A page is cached, so a
    resumed run does not re-request pages it already has. The walk stops on an
    empty page, and the count is checked against `stats.totalCrags` only as a
    sanity signal — the two numbers are different measures, so a difference is
    reported, not treated as an error.
    """
    ensure_dirs(OPENBETA_RAW, os.path.join(OPENBETA_RAW, "pages"))
    started = now()
    rows = []
    seen = set()
    offset = 0
    pages = 0

    def fetch_page(page_offset: int):
        path = _page_path(page_offset)
        payload = None if refresh else read_json(path)
        if payload is None:
            payload = graphql(AREA_QUERY, {"limit": PAGE, "offset": page_offset})
            write_json(path, {"fetchedAt": now(), "offset": page_offset, "payload": payload})
        return page_offset, payload

    # Rounds of independent pages in parallel. The API has no total count, so a
    # round that returns a short or empty page is the end of the walk.
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        while offset < PAGE * MAX_PAGES:
            offsets = [offset + index * PAGE for index in range(ROUND)]
            results = sorted(pool.map(fetch_page, offsets))
            reached_end = False
            for page_offset, payload in results:
                body = payload.get("payload") or payload
                data = (body.get("data") or {}).get("areas") or []
                if not data:
                    reached_end = True
                    continue
                pages += 1
                for area in data:
                    uid = area.get("uuid")
                    if not uid or uid in seen:
                        continue
                    seen.add(uid)
                    rows.append(area)
                if len(data) < PAGE:
                    reached_end = True
            if reached_end:
                break
            offset += ROUND * PAGE

    out = os.path.join(OPENBETA_RAW, "areas.ndjson")
    count = write_jsonl(out, rows)
    stats = {}
    try:
        stats = (graphql(STATS_QUERY).get("data") or {}).get("stats") or {}
    except Exception as err:  # noqa: BLE001 - the audit records the failure
        stats = {"error": str(err)}
    meta = {
        "source": "openbeta",
        "endpoint": "https://api.openbeta.io/graphql",
        "fetchedAt": now(),
        "startedAt": started,
        "pages": pages,
        "areas": count,
        "duplicateUuids": len(seen) - count,
        "apiStats": stats,
        "queryVersion": "areas-v1",
    }
    write_json(os.path.join(OPENBETA_RAW, "areas.meta.json"), meta)
    return meta


def fetch_parquet_crosscheck(refresh: bool = False) -> dict:
    """Download the latest route Parquet and count climbs per path token.

    The file is a cross-check only. It is not joined to the hierarchy and it is
    never used to invent an area: its `pathTokens` columns are truncated to five
    levels by the exporter's own SQL.
    """
    ensure_dirs(os.path.join(OPENBETA_RAW, "parquet"))
    target = os.path.join(OPENBETA_RAW, "parquet", "openbeta-climbs.parquet")
    manifest_path = os.path.join(OPENBETA_RAW, "parquet", "crosscheck.json")
    cached = read_json(manifest_path)
    if cached and os.path.exists(target) and not refresh:
        return cached

    release = read_json(os.path.join(OPENBETA_RAW, "parquet", "release.json"))
    if not release or refresh:
        release = http_bytes(RELEASES_URL, accept="application/vnd.github+json")
        import json as _json

        release = _json.loads(release)
        write_json(os.path.join(OPENBETA_RAW, "parquet", "release.json"), release)

    asset = next(
        (a for a in release.get("assets") or [] if str(a.get("name", "")).endswith(".parquet")),
        None,
    )
    if not asset:
        payload = {"status": "unavailable", "reason": "no parquet asset on the latest release"}
        write_json(manifest_path, payload)
        return payload

    download(asset["browser_download_url"], target, expected_bytes=asset.get("size"))
    import duckdb

    con = duckdb.connect()
    total = con.execute("SELECT count(*) FROM read_parquet(?)", [target]).fetchone()[0]
    columns = [row[0] for row in con.execute("DESCRIBE SELECT * FROM read_parquet(?)", [target]).fetchall()]
    countries = con.execute(
        """
        SELECT country, count(*) AS climbs
        FROM read_parquet(?)
        WHERE country IS NOT NULL AND country <> ''
        GROUP BY country ORDER BY climbs DESC
        """,
        [target],
    ).fetchall()
    payload = {
        "status": "ok",
        "asset": asset.get("name"),
        "release": release.get("tag_name"),
        "publishedAt": release.get("published_at"),
        "bytes": os.path.getsize(target),
        "climbs": total,
        "columns": columns,
        "countries": {str(name): int(count) for name, count in countries},
        "note": "route-level cross-check only; the exporter truncates pathTokens to 5 levels",
        "fetchedAt": now(),
    }
    write_json(manifest_path, payload)
    return payload

#!/usr/bin/env python3
"""Wikidata: the global candidate base (CC0 1.0).

Six small datasets, each paged and cached per offset, so a stopped run resumes
where it stopped and a changed endpoint cannot silently rewrite the baseline:

  base        mountains with a coordinate, an English label and, where stated,
              elevation, prominence and topographic isolation;
  country     P17, as a country name;
  range       P4552, as a mountain-range name;
  sitelink    an English Wikipedia article (one lineage with Wikidata);
  first       a first-ascent statement (P793 = first ascent, Q1194369), with its
              date and participant qualifiers;
  glacier     every glacier with a coordinate, used as environment evidence.

No elevation cutoff is applied here. A low mountain is a candidate; whether it
qualifies is a scoring decision, not a filter.
"""

from __future__ import annotations

import os
import time

from .common import (
    WIKIDATA_RAW,
    ensure_dirs,
    now,
    number,
    parse_wkt_point,
    read_json,
    sparql,
    today,
    write_json,
)

PAGE = 10000

MOUNTAIN = "wd:Q8502"
GLACIER = "wd:Q35666"
FIRST_ASCENT = "wd:Q1194369"

QUERIES = {
    "base": (
        ["qid", "name", "lon", "lat", "ele", "prom", "iso"],
        """
SELECT ?m ?label ?coord ?ele ?prom ?iso WHERE {
  ?m wdt:P31/wdt:P279* MOUNTAIN ;
     wdt:P625 ?coord ;
     rdfs:label ?label .
  FILTER(lang(?label) = "en")
  OPTIONAL { ?m wdt:P2044 ?ele }
  OPTIONAL { ?m wdt:P2660 ?prom }
  OPTIONAL { ?m wdt:P2659 ?iso }
}
ORDER BY ?m""",
    ),
    "country": (
        ["qid", "country"],
        """
SELECT ?m ?countryLabel WHERE {
  ?m wdt:P31/wdt:P279* MOUNTAIN ; wdt:P17 ?country .
  ?country rdfs:label ?countryLabel .
  FILTER(lang(?countryLabel) = "en")
}
ORDER BY ?m""",
    ),
    "range": (
        ["qid", "range"],
        """
SELECT ?m ?rangeLabel WHERE {
  ?m wdt:P31/wdt:P279* MOUNTAIN ; wdt:P4552 ?range .
  ?range rdfs:label ?rangeLabel .
  FILTER(lang(?rangeLabel) = "en")
}
ORDER BY ?m""",
    ),
    "sitelink": (
        ["qid", "url"],
        """
SELECT ?m ?article WHERE {
  ?m wdt:P31/wdt:P279* MOUNTAIN .
  ?article schema:about ?m ; schema:isPartOf <https://en.wikipedia.org/> .
}
ORDER BY ?m""",
    ),
    "first": (
        ["qid", "date", "person"],
        """
SELECT ?m ?date ?personLabel WHERE {
  ?m wdt:P31/wdt:P279* MOUNTAIN ; p:P793 ?statement .
  ?statement ps:P793 FIRST_ASCENT .
  OPTIONAL { ?statement pq:P585 ?date }
  OPTIONAL {
    ?statement pq:P710 ?person .
    ?person rdfs:label ?personLabel .
    FILTER(lang(?personLabel) = "en")
  }
}
ORDER BY ?m""",
    ),
    "glacier": (
        ["qid", "name", "lon", "lat"],
        """
SELECT ?g ?label ?coord WHERE {
  ?g wdt:P31/wdt:P279* GLACIER ;
     wdt:P625 ?coord ;
     rdfs:label ?label .
  FILTER(lang(?label) = "en")
}
ORDER BY ?g""",
    ),
}


def _qid(binding) -> str:
    value = str((binding or {}).get("value") or "")
    if "/" in value:
        value = value.rsplit("/", 1)[-1]
    return value


def _literal(binding) -> str:
    return str((binding or {}).get("value") or "").strip()


def _parse(kind: str, row: dict):
    """One SPARQL binding as one compact row, or None when it cannot be used."""
    if kind == "base":
        qid = _qid(row.get("m"))
        name = _literal(row.get("label"))
        lat, lon = parse_wkt_point(_literal(row.get("coord")))
        if not qid or not name or lat is None:
            return None
        iso = number(_literal(row.get("iso")))
        return [
            qid,
            name,
            round(lon, 6),
            round(lat, 6),
            number(_literal(row.get("ele"))),
            number(_literal(row.get("prom"))),
            round(iso, 3) if iso is not None and iso < 1000 else None,
        ]
    if kind in {"country", "range"}:
        qid = _qid(row.get("m"))
        text = _literal(row.get("countryLabel" if kind == "country" else "rangeLabel"))
        return [qid, text] if qid and text else None
    if kind == "sitelink":
        qid = _qid(row.get("m"))
        url = _literal(row.get("article"))
        return [qid, url] if qid and url else None
    if kind == "first":
        qid = _qid(row.get("m"))
        if not qid:
            return None
        return [qid, _literal(row.get("date"))[:40], _literal(row.get("personLabel"))[:120]]
    if kind == "glacier":
        qid = _qid(row.get("g"))
        name = _literal(row.get("label"))
        lat, lon = parse_wkt_point(_literal(row.get("coord")))
        if not qid or lat is None:
            return None
        return [qid, name, round(lon, 6), round(lat, 6)]
    raise ValueError(kind)


def _page_path(kind: str, offset: int) -> str:
    return os.path.join(WIKIDATA_RAW, f"{kind}-{offset:07d}.json")


def fetch(kind: str, *, refresh: bool = False, page: int = PAGE) -> int:
    """Walk one dataset, one cached page at a time. Returns the row count."""
    ensure_dirs(WIKIDATA_RAW)
    columns, query = QUERIES[kind]
    query = (
        query.replace("MOUNTAIN", MOUNTAIN)
        .replace("FIRST_ASCENT", FIRST_ASCENT)
        .replace("GLACIER", GLACIER)
    )
    offset = 0
    total = 0
    while True:
        path = _page_path(kind, offset)
        cached = None if refresh else read_json(path)
        if cached is None:
            rows = []
            bindings = sparql(f"{query}\nLIMIT {page} OFFSET {offset}")
            for binding in bindings:
                parsed = _parse(kind, binding)
                if parsed is not None:
                    rows.append(parsed)
            cached = {
                "kind": kind,
                "offset": offset,
                "columns": columns,
                "rows": rows,
                # The endpoint's count decides whether another page exists, not
                # the number of rows that survived parsing. A page of 10,000
                # bindings with six unusable rows is not the last page.
                "bindings": len(bindings),
                "fetchedAt": now(),
            }
            write_json(path, cached)
        count = len(cached.get("rows") or [])
        returned = int(cached.get("bindings") or count)
        total += count
        print(f"wikidata {kind}: offset {offset:,} rows {count:,}", flush=True)
        if returned < page:
            break
        offset += page
        time.sleep(0.2)
    write_json(
        os.path.join(WIKIDATA_RAW, "index.json"),
        {"generated": today(), "page": page, "datasets": summary()},
    )
    return total


def load(kind: str, column_count: int | None = None) -> list[list]:
    """Every cached row of one dataset, in page order."""
    pages = (
        sorted(
            name
            for name in os.listdir(WIKIDATA_RAW)
            if name.startswith(f"{kind}-") and name.endswith(".json")
        )
        if os.path.isdir(WIKIDATA_RAW)
        else []
    )
    rows: list[list] = []
    for name in pages:
        payload = read_json(os.path.join(WIKIDATA_RAW, name), {}) or {}
        for row in payload.get("rows") or []:
            if column_count is not None and len(row) != column_count:
                continue
            rows.append(row)
    return rows


def _dataset_summary(kind: str) -> dict:
    pages = (
        sorted(
            name
            for name in os.listdir(WIKIDATA_RAW)
            if name.startswith(f"{kind}-") and name.endswith(".json")
        )
        if os.path.isdir(WIKIDATA_RAW)
        else []
    )
    rows = 0
    for name in pages:
        payload = read_json(os.path.join(WIKIDATA_RAW, name), {}) or {}
        rows += len(payload.get("rows") or [])
    return {"pages": len(pages), "rows": rows}


def summary() -> dict:
    return {kind: _dataset_summary(kind) for kind in sorted(QUERIES)}

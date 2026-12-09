#!/usr/bin/env python3
"""Exact heights for the objectives that reach publication.

The bulk base query reads the truthy value without its unit, because the
statement-with-unit form times out on QLever at world scale. That is enough to
find a candidate, but not to state a height: Wikidata writes some United States
peaks in feet.

This stage asks a second, small question for the objects that can publish or sit
just below the gate: what unit does the source put on this height? The answer is
cached under `.cache/alpine/raw/wikidata/units.json`, so a rebuild is offline and
identical. A value with no cached unit keeps the bound rule in
`wikidata._metres`, and its evidence says so.
"""

from __future__ import annotations

import os

from .common import WIKIDATA_RAW, ensure_dirs, now, number, read_json, sparql, write_json

CACHE = os.path.join(WIKIDATA_RAW, "units.json")
BATCH = 50
FOOT = "Q3710"
METRE = "Q11573"

PREFIXES = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
"""

QUERY = """
SELECT ?m ?eleAmount ?eleUnit ?promAmount ?promUnit WHERE {
  VALUES ?m { %s }
  OPTIONAL {
    ?m p:P2044/psv:P2044 ?eleValue .
    OPTIONAL { ?eleValue wikibase:quantityAmount ?eleAmount }
    OPTIONAL { ?eleValue wikibase:quantityUnit ?eleUnit }
  }
  OPTIONAL {
    ?m p:P2660/psv:P2660 ?promValue .
    OPTIONAL { ?promValue wikibase:quantityAmount ?promAmount }
    OPTIONAL { ?promValue wikibase:quantityUnit ?promUnit }
  }
}
"""


def _unit(value: str) -> str:
    text = str(value or "").rstrip("/")
    return text.rsplit("/", 1)[-1] if text else ""


def load() -> dict:
    """The cached unit answers, by QID. Empty when the stage never ran."""
    return (read_json(CACHE, {}) or {}).get("units") or {}


def fetch(qids: list[str], refresh: bool = False) -> int:
    """Ask for the stated unit of elevation and prominence, batch by batch."""
    ensure_dirs(WIKIDATA_RAW)
    cached = {} if refresh else load()
    wanted = [qid for qid in sorted(set(qids)) if qid and qid not in cached]
    for start in range(0, len(wanted), BATCH):
        batch = wanted[start : start + BATCH]
        values = " ".join(f"wd:{qid}" for qid in batch)
        answers: dict[str, dict] = {qid: {"ele": [], "prom": []} for qid in batch}
        for binding in sparql(PREFIXES + (QUERY % values)):
            qid = str(binding.get("m", {}).get("value", "")).rstrip("/").rsplit("/", 1)[-1]
            if qid not in answers:
                continue
            for key, amount_field, unit_field in (
                ("ele", "eleAmount", "eleUnit"),
                ("prom", "promAmount", "promUnit"),
            ):
                amount = number(str(binding.get(amount_field, {}).get("value", "")))
                if amount is None:
                    continue
                answers[qid][key].append(
                    [amount, _unit(str(binding.get(unit_field, {}).get("value", "")))]
                )
        cached.update(answers)
        print(f"units: {min(start + BATCH, len(wanted)):,}/{len(wanted):,}", flush=True)
    write_json(
        CACHE,
        {
            "generated": now(),
            "note": "Stated unit per QID for elevation (P2044) and prominence (P2660).",
            "units": cached,
        },
    )
    return len(cached)


def stated(qid: str, field: str, metres: float | None, units: dict) -> tuple[float | None, str]:
    """A height in metres with its unit, when the cached statement matches it.

    `metres` is the value the bulk import kept, which may already be converted
    from feet by the bound rule. The statement amount is compared with it, so the
    right statement wins when a mountain carries more than one.
    """
    if metres is None:
        return None, ""
    for amount, unit in (units.get(qid) or {}).get(field) or []:
        if amount is None:
            continue
        if abs(amount - metres) <= 0.6 or abs(round(amount / 3.28084, 1) - metres) <= 0.6:
            if unit == FOOT:
                return round(amount / 3.28084, 1), f"{amount:g} ft"
            if unit == METRE:
                return amount, f"{amount:g} m"
            if unit:
                return amount, f"{amount:g} {unit}"
    return metres, f"{metres:g} m (bound)"

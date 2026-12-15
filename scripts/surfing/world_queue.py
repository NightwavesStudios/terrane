#!/usr/bin/env python3
"""Build the world coastal queue in `data/surfing/queue.json`.

The queue started as a small hand-written list. This script widens it to every
country with a coast that Geofabrik covers, splits the large countries by state,
province, region or federal district, and records coastal countries with no
extract as skipped with a reason. It keeps every existing entry untouched.

Usage:
  python3 scripts/surfing/world_queue.py /path/to/geofabrik-index-v1-nogeom.json
"""
from __future__ import annotations

import collections
import json
import pathlib
import re
import sys
import unicodedata

import pycountry

ROOT = pathlib.Path(__file__).resolve().parents[2]
QUEUE = ROOT / "data" / "surfing" / "queue.json"

NAME_FIX = {
    "United States of America": "United States",
    "Congo (Republic/Brazzaville)": "Republic of the Congo",
    "Congo (Democratic Republic/Kinshasa)": "Democratic Republic of the Congo",
    "Ivory Coast": "Côte d'Ivoire",
    "Swaziland": "Eswatini",
    "East Timor": "Timor-Leste",
    "Myanmar (a.k.a. Burma)": "Myanmar",
    "Sao Tome and Principe": "São Tomé and Príncipe",
    "Cape Verde": "Cabo Verde",
    "Micronesia": "Federated States of Micronesia",
    "Wallis et Futuna": "Wallis and Futuna",
    "Virgin Islands": "United States Virgin Islands",
    "Saint Helena, Ascension, and Tristan da Cunha": "Saint Helena, Ascension and Tristan da Cunha",
    "Bosnia-Herzegovina": "Bosnia and Herzegovina",
    "Turkey": "Türkiye",
}

COASTAL_AFRICA = "DZ AO BJ CM CV CG CD DJ EG GQ ER GA GH GN GW CI KE LR LY MG MR MU MA MZ NA NG ST SN SC SL SO ZA SD TZ TG TN".split()
COASTAL_ASIA = "BD BN KH CN TL GE IN ID IR IQ IL JO KW LB MY MV MM KP OM PK PS PH QA SA SG KR LK SY TW TH TR AE VN YE".split()
COASTAL_EUROPE = "AL BE BA BG HR CY DK EE FO FI FR DE GR IS IE IT LV LT MT MC ME NL NO PL PT RO RU SI ES SE UA GB".split()
COASTAL_AMERICAS = "BS BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US AR BR CL CO EC GY PE SR UY VE".split()
COASTAL_OCEANIA = "AU CK FJ KI MH FM NR NC NZ NU PW PG WS SB TK TO TV VU WF PN".split()
COASTAL = set(COASTAL_AFRICA + COASTAL_ASIA + COASTAL_EUROPE + COASTAL_AMERICAS + COASTAL_OCEANIA)


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def main() -> int:
    index = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    ledger = json.loads(QUEUE.read_text(encoding="utf-8"))
    regions = ledger["regions"]
    have_ids = {row["id"] for row in regions}
    have_prefixes = {row["prefix"] for row in regions if row.get("prefix")}
    have_pairs = {(row["extract"], row["label"]) for row in regions if row.get("extract")}

    feat_by_id = {feature["properties"]["id"]: feature["properties"] for feature in index["features"]}
    feat_by_iso2: dict[str, list[dict]] = {}
    for feature in index["features"]:
        props = feature["properties"]
        codes = props.get("iso3166-1:alpha2") or []
        if codes:
            feat_by_iso2.setdefault(codes[0], []).append(props)

    def extract_of(props_or_id) -> str:
        props = feat_by_id[props_or_id] if isinstance(props_or_id, str) else props_or_id
        return (
            props["urls"]["pbf"]
            .replace("https://download.geofabrik.de/", "")
            .replace("-latest.osm.pbf", "")
        )

    def iso3(alpha2: str) -> str | None:
        country = pycountry.countries.get(alpha_2=alpha2)
        return country.alpha_3 if country else None

    new: list[dict] = []

    def add(entry: dict) -> None:
        if entry["id"] in have_ids:
            raise SystemExit(f"duplicate id {entry['id']}")
        if entry["prefix"] in have_prefixes:
            raise SystemExit(f"duplicate prefix {entry['prefix']}")
        have_ids.add(entry["id"])
        have_prefixes.add(entry["prefix"])
        new.append(entry)

    def pending(rid, label, country, iso, extract, prefix, adm=1, shapes=None, note=None):
        key = (extract, label)
        if key in have_pairs:
            return
        entry = {
            "id": rid,
            "label": label,
            "country": country,
            "iso": iso,
            "adm": adm,
            "shapes": shapes,
            "prefix": prefix,
            "extract": extract,
            "status": "pending",
            "reason": None,
            "counts": None,
            "thin": False,
        }
        if note:
            entry["extractNote"] = note
        add(entry)
        have_pairs.add(key)

    def skipped(rid, label, country, iso, prefix, reason):
        add(
            {
                "id": rid,
                "label": label,
                "country": country,
                "iso": iso,
                "adm": 1,
                "shapes": None,
                "prefix": prefix,
                "extract": None,
                "status": "skipped",
                "reason": reason,
                "counts": None,
                "thin": False,
            }
        )

    # Countries already tested, split, or refused as a whole.
    covered = {row["iso"] for row in regions if row["status"] in ("done", "skipped")}
    covered |= {
        "ESP", "PRT", "FRA", "ZAF", "GBR", "AUS", "NZL", "USA", "IDN",
        "CAN", "CHN", "IND", "JPN", "ITA", "NOR", "RUS",
    }

    # 1. The batch for this turn: small extracts first.
    for rid, pref in [
        ("malta", "mt"), ("cyprus", "cy"), ("montenegro", "me"), ("slovenia", "si"),
        ("albania", "al"), ("lebanon", "lb"), ("cape-verde", "cv"), ("seychelles", "sc"),
    ]:
        props = feat_by_id[rid]
        pending(rid, NAME_FIX.get(props["name"], props["name"]), NAME_FIX.get(props["name"], props["name"]),
                iso3(props["iso3166-1:alpha2"][0]), extract_of(props), pref)

    # 2. Large countries split by state, province, region or district.
    for rid, label, abbr in [
        ("alabama", "Alabama", "al"), ("alaska", "Alaska", "ak"), ("connecticut", "Connecticut", "ct"),
        ("delaware", "Delaware", "de"), ("florida", "Florida", "fl"), ("georgia", "Georgia", "ga"),
        ("louisiana", "Louisiana", "la"), ("maine", "Maine", "me"), ("maryland", "Maryland", "md"),
        ("massachusetts", "Massachusetts", "ma"), ("mississippi", "Mississippi", "ms"),
        ("new-hampshire", "New Hampshire", "nh"), ("new-jersey", "New Jersey", "nj"),
        ("new-york", "New York", "ny"), ("north-carolina", "North Carolina", "nc"),
        ("oregon", "Oregon", "or"), ("rhode-island", "Rhode Island", "ri"),
        ("south-carolina", "South Carolina", "sc"), ("texas", "Texas", "tx"),
        ("virginia", "Virginia", "va"), ("washington", "Washington", "wa"),
    ]:
        pending(f"us-{rid}", label, "United States", "USA", extract_of(f"us/{rid}"), f"us-{abbr}")

    for rid, label, abbr in [
        ("british-columbia", "British Columbia", "bc"), ("new-brunswick", "New Brunswick", "nb"),
        ("newfoundland-and-labrador", "Newfoundland and Labrador", "nl"),
        ("nova-scotia", "Nova Scotia", "ns"), ("prince-edward-island", "Prince Edward Island", "pe"),
        ("quebec", "Quebec", "qc"),
    ]:
        pending(f"canada-{rid}", label, "Canada", "CAN", extract_of(rid), f"ca-{abbr}")

    for rid, label, abbr in [
        ("hong-kong", "Hong Kong", "hk"), ("macau", "Macau", "mo"), ("shanghai", "Shanghai", "sh"),
        ("tianjin", "Tianjin", "tj"), ("hainan", "Hainan", "hi"), ("fujian", "Fujian", "fj"),
        ("guangdong", "Guangdong", "gd"), ("guangxi", "Guangxi", "gx"), ("hebei", "Hebei", "he"),
        ("jiangsu", "Jiangsu", "js"), ("liaoning", "Liaoning", "ln"), ("shandong", "Shandong", "sd"),
        ("zhejiang", "Zhejiang", "zj"),
    ]:
        pending(f"china-{rid}", label, "China", "CHN", extract_of(rid), f"cn-{abbr}")

    for zid, label, pref in [
        ("southern-zone", "Southern Zone", "in-south"),
        ("western-zone", "Western Zone", "in-west"),
        ("eastern-zone", "Eastern Zone", "in-east"),
    ]:
        pending(f"india-{zid}", label, "India", "IND", extract_of(zid), pref)

    for rid, label, pref in [
        ("hokkaido", "Hokkaidō", "jp-hokkaido"), ("tohoku", "Tōhoku", "jp-tohoku"),
        ("kanto", "Kantō", "jp-kanto"), ("chubu", "Chūbu", "jp-chubu"),
        ("kansai", "Kansai", "jp-kansai"), ("chugoku", "Chūgoku", "jp-chugoku"),
        ("shikoku", "Shikoku", "jp-shikoku"), ("kyushu", "Kyūshū", "jp-kyushu"),
    ]:
        pending(f"japan-{rid}", label, "Japan", "JPN", extract_of(rid), pref)

    for rid, label, pref in [
        ("nord-ovest", "Nord-Ovest", "it-nw"), ("nord-est", "Nord-Est", "it-ne"),
        ("centro", "Centro", "it-centro"), ("sud", "Sud", "it-sud"), ("isole", "Isole", "it-isole"),
    ]:
        pending(f"italy-{rid}", label, "Italy", "ITA", extract_of(rid), pref)

    for rid, label, pref in [
        ("nord-norge", "Nord-Norge", "no-nord"), ("vestlandet", "Vestlandet", "no-vest"),
        ("sorlandet", "Sørlandet", "no-sor"), ("trondelag", "Trøndelag", "no-trondelag"),
        ("ostlandet", "Østlandet", "no-ost"),
    ]:
        pending(f"norway-{rid}", label, "Norway", "NOR", extract_of(rid), pref)

    for rid, label, pref in [
        ("far-eastern-fed-district", "Far Eastern", "ru-fe"),
        ("northwestern-fed-district", "Northwestern", "ru-nw"),
        ("south-fed-district", "Southern", "ru-south"),
        ("north-caucasus-fed-district", "North Caucasus", "ru-nc"),
    ]:
        pending(f"russia-{rid}", label, "Russia", "RUS", extract_of(rid), pref)

    for rid, label, pref in [
        ("poitou-charentes", "Poitou-Charentes", "fr-poi"),
        ("basse-normandie", "Basse-Normandie", "fr-bn"),
        ("haute-normandie", "Haute-Normandie", "fr-hn"),
        ("nord-pas-de-calais", "Nord-Pas-de-Calais", "fr-npdc"),
        ("picardie", "Picardie", "fr-pic"),
    ]:
        pending(f"france-{rid}", label, "France", "FRA", extract_of(rid), pref, adm=2)

    pending(
        "northern-ireland", "Northern Ireland", "United Kingdom", "GBR",
        extract_of("ireland-and-northern-ireland"), "gb-nir", adm=1, shapes=["Northern Ireland"],
    )

    # 3. Combined extracts: one entry per country that shares the file.
    combined = [
        ("senegal-and-gambia", "gambia", "Gambia", "Gambia", "GMB", "gm"),
        ("israel-and-palestine", "israel", "Israel", "Israel", "ISR", "il"),
        ("israel-and-palestine", "palestine", "Palestine", "Palestine", "PSE", "ps"),
        ("haiti-and-domrep", "haiti", "Haiti", "Haiti", "HTI", "ht"),
        ("haiti-and-domrep", "dominican-republic", "Dominican Republic", "Dominican Republic", "DOM", "do"),
        ("malaysia-singapore-brunei", "malaysia", "Malaysia", "Malaysia", "MYS", "my"),
        ("malaysia-singapore-brunei", "singapore", "Singapore", "Singapore", "SGP", "sg"),
        ("malaysia-singapore-brunei", "brunei", "Brunei", "Brunei", "BRN", "bn"),
        ("gcc-states", "saudi-arabia", "Saudi Arabia", "Saudi Arabia", "SAU", "sa"),
        ("gcc-states", "oman", "Oman", "Oman", "OMN", "om"),
        ("gcc-states", "united-arab-emirates", "United Arab Emirates", "United Arab Emirates", "ARE", "ae"),
        ("gcc-states", "kuwait", "Kuwait", "Kuwait", "KWT", "kw"),
        ("gcc-states", "bahrain", "Bahrain", "Bahrain", "BHR", "bh"),
        ("gcc-states", "qatar", "Qatar", "Qatar", "QAT", "qa"),
        ("east-timor", "east-timor", "Timor-Leste", "Timor-Leste", "TLS", "tl"),
    ]
    for gid, rid, label, country, iso, pref in combined:
        pending(rid, label, country, iso, extract_of(gid), pref)

    # 4. Coastal territories with extracts of their own.
    for gid, rid, label, country, iso, pref in [
        ("greenland", "greenland", "Greenland", "Greenland", "GRL", "gl"),
        ("saint-helena-ascension-and-tristan-da-cunha", "saint-helena",
         "Saint Helena, Ascension and Tristan da Cunha", "Saint Helena, Ascension and Tristan da Cunha", "SHN", "sh"),
        ("bermuda", "bermuda", "Bermuda", "Bermuda", "BMU", "bm"),
        ("falklands", "falkland-islands", "Falkland Islands", "Falkland Islands", "FLK", "fk"),
        ("us/puerto-rico", "puerto-rico", "Puerto Rico", "Puerto Rico", "PRI", "pr"),
        ("us/us-virgin-islands", "us-virgin-islands", "United States Virgin Islands",
         "United States Virgin Islands", "VIR", "vi"),
        ("guadeloupe", "guadeloupe", "Guadeloupe", "Guadeloupe", "GLP", "gp"),
        ("martinique", "martinique", "Martinique", "Martinique", "MTQ", "mq"),
        ("guyane", "french-guiana", "French Guiana", "French Guiana", "GUF", "gf"),
        ("mayotte", "mayotte", "Mayotte", "Mayotte", "MYT", "yt"),
        ("new-caledonia", "new-caledonia", "New Caledonia", "New Caledonia", "NCL", "nc"),
        ("cook-islands", "cook-islands", "Cook Islands", "Cook Islands", "COK", "ck"),
        ("niue", "niue", "Niue", "Niue", "NIU", "nu"),
        ("tokelau", "tokelau", "Tokelau", "Tokelau", "TKL", "tk"),
        ("pitcairn-islands", "pitcairn-islands", "Pitcairn Islands", "Pitcairn Islands", "PCN", "pn"),
        ("wallis-et-futuna", "wallis-and-futuna", "Wallis and Futuna", "Wallis and Futuna", "WLF", "wf"),
    ]:
        pending(rid, label, country, iso, extract_of(gid), pref)

    # 5. Every remaining coastal country Geofabrik covers, whole country.
    combined_ids = {
        "senegal-and-gambia", "israel-and-palestine", "haiti-and-domrep",
        "malaysia-singapore-brunei", "gcc-states",
    }
    for alpha2, plist in sorted(feat_by_iso2.items()):
        if alpha2 not in COASTAL:
            continue
        for props in plist:
            if props["id"] in combined_ids or props["id"].startswith("us/") or props["id"] == "mexico":
                continue
            iso = iso3(alpha2)
            if not iso or iso in covered:
                continue
            name = NAME_FIX.get(props["name"], props["name"])
            rid = slug(name)
            if rid in have_ids:
                rid = slug(props["id"])
            pref = alpha2.lower()
            if pref in have_prefixes:
                pref = f"{pref}-{iso.lower()}"
            pending(rid, name, name, iso, extract_of(props), pref)

    # 6. Coastal countries with no Geofabrik extract: refused with a reason.
    for rid, label, country, iso, pref in [
        ("comoros", "Comoros", "Comoros", "COM", "km"),
        ("antigua-and-barbuda", "Antigua and Barbuda", "Antigua and Barbuda", "ATG", "ag"),
        ("barbados", "Barbados", "Barbados", "BRB", "bb"),
        ("dominica", "Dominica", "Dominica", "DMA", "dm"),
        ("grenada", "Grenada", "Grenada", "GRD", "gd"),
        ("saint-kitts-and-nevis", "Saint Kitts and Nevis", "Saint Kitts and Nevis", "KNA", "kn"),
        ("saint-lucia", "Saint Lucia", "Saint Lucia", "LCA", "lc"),
        ("saint-vincent-and-the-grenadines", "Saint Vincent and the Grenadines",
         "Saint Vincent and the Grenadines", "VCT", "vc"),
        ("trinidad-and-tobago", "Trinidad and Tobago", "Trinidad and Tobago", "TTO", "tt"),
        ("isle-of-man", "Isle of Man", "Isle of Man", "IMN", "im"),
        ("gibraltar", "Gibraltar", "Gibraltar", "GIB", "gi"),
    ]:
        if rid not in have_ids and pref not in have_prefixes:
            skipped(
                rid, label, country, iso, pref,
                "No Geofabrik OpenStreetMap extract is published for this country, so there is no extract to test.",
            )

    regions.extend(new)
    ledger["updated"] = "2026-12-15"
    QUEUE.write_text(json.dumps(ledger, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    counts = collections.Counter(row["status"] for row in regions)
    print(f"added {len(new)} regions; ledger {len(regions)}: {dict(counts)}")
    print("first pending:", [(row["id"], row["extract"]) for row in regions if row["status"] == "pending"][:10])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

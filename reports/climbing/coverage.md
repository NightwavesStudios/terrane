# Climbing coverage

Generated 2026-12-09 by `scripts/climbing/run.py build`.

Hierarchy only: areas, crags, sectors and boulders. No route, problem or grade row is
imported. A published row states that a climbing destination exists and where it is;
it states nothing about access, closures or conditions.

## Sources

| Source | Licence | Areas fetched | Note |
| --- | --- | ---: | --- |
| OpenBeta GraphQL | CC0 1.0 | 52,926 | area tree, `metadata.mp_id`, discipline totals |
| OpenBeta Parquet | CC0 1.0 | 226,774 (release) | route-level count cross-check only |
| OSM via Geofabrik | ODbL 1.0 | 34,844 parsed rows from 439 extracts | relation members resolved |

## Result

- Discovered canonical entities: **83,894**
- Published (verified + corroborated): **56,829**
- Verified: 35,254
- Corroborated: 21,575
- Unconfirmed (kept, not published): 27,065
- Countries with a published row: 261
- External links: 37,377

## Segments

| Segment | Discovered | Verified | Corroborated | Unconfirmed | Published | Leaf | Countries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| bouldering | 29,248 | 18,213 | 9,797 | 1,238 | 28,010 | 23,363 | 53 |
| single pitch | 33,164 | 18,618 | 13,891 | 655 | 32,509 | 27,626 | 68 |
| multi pitch | 553 | 1 | 523 | 29 | 524 | 533 | 25 |
| ice | 1,019 | 173 | 805 | 41 | 978 | 660 | 24 |

## Reconciliation

- OSM features considered: 31,900
- OpenBeta areas: 52,926
- Auto-linked to an OpenBeta area: 932
- Review queue: 659 (written to `match-candidates.json`, never merged)

## Gaps

- OpenBeta's area aggregate has no pitch distribution, so multi-pitch membership comes from OSM tags only.
- The OpenBeta Parquet export is route-level, has no pitch column and truncates pathTokens to five levels; it is a count cross-check only.
- OpenBeta/climbing-data says its raw route files are unavailable.
- Mountain Project, theCrag and 27 Crags have no authorized bulk access here; only Mountain Project ids that OpenBeta publishes are stored.
- OSM climbing tagging is sparse and uneven; an absent tag is not evidence that climbing is absent.
- Areas outside OpenBeta's country roots cannot join its hierarchy and stay unresolved by design.
- Existence is not access: no row makes a claim about permission, closure or conditions.

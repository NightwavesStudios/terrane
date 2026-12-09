# Climbing baseline

Written 2026-12-08 before the canonical build.

## What exists in Terrane today

- Climbing destination rows in the repository: **0**.
- `src/data/categories.json` has no climbing category, and no climbing source is registered as a map-cell source.
- There is no server database. The app is static; data is committed JSON plus the R2 cell store.

## OpenBeta

- GraphQL area rows: **0** in 0 pages.
- API stats: None
- Parquet cross-check: not run; 0 climbs, release None.
- Rows without coordinates: 0; rows without a name: 0.
- Depth distribution: .
- `Area.metadata.mp_id` is present, so a Mountain Project id can be stored without scraping.
- `Area.aggregate.byDiscipline` gives totals for trad, sport, bouldering, tr, ice, mixed, alpine, snow and aid.
- There is no pitch distribution in the area aggregate and no pitch column in the Parquet export.
- `OpenBeta/openbeta-export` does not exist. `OpenBeta/climbing-data` says its raw route files are unavailable.

## OpenStreetMap

- Extracts parsed: 0 of 0 planned.
- Climbing features: 0.
- The tree is carried by `site=climbing` relations; the two-pass reader resolves their members.

## Named gaps before any import

- A world OSM pass cannot keep the planet on disk. The reader deletes each extract after two passes.
- OpenBeta multi-pitch evidence is unavailable at area level: no pitch counts, and route length is not evidence.
- OSM ice tags are sparse. No frozen waterfall is treated as a destination without a climbing tag.
- Mountain Project, theCrag and 27 Crags remain link targets, not sources.

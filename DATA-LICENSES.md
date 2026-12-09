# Data licences and attribution

Terrane's code is MIT-licensed (see `LICENSE`). The **data** is not: each source
keeps its own licence, and the derived cell files carry the obligations of every
source that contributed to them. This file records the source, licence, required
attribution and the practical obligation for each feed.

The machine-readable registry is `src/data/sources.json`; `scripts/validate-data.mjs`
refuses a source without `licence`, `licenceUrl`, `attribution` and `terms`.
`/coverage` links every licence, and every feature card prints its source and
licence.

## Sources

| Source | Used for | Licence | Attribution | Obligation |
| --- | --- | --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), via [Geofabrik](https://download.geofabrik.de/) | Points and hiking routes | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors | Attribution; share-alike for a derived database. Keep the notice on any redistributed extract. |
| [Wikidata](https://www.wikidata.org/) | Destination atlas, long tail and one-line descriptions; alpine objectives, first-ascent statements, mountain ranges and glacier coordinates | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Wikidata contributors (courtesy) | No legal requirement; attribution is good practice. |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Destination photographs | Per file (CC BY, CC BY-SA, CC0 or public domain) | The photographer named on the file page | Credit and licence link on every image; the file page is linked. No image is copied into the repository or the cell store. |
| [Recreation.gov RIDB](https://ridb.recreation.gov/) | US federal facilities and campsites | Public domain (US Government) | Recreation.gov / RIDB | None; retain provenance. |
| [US Forest Service](https://www.fs.usda.gov/about-agency/open-data) | Recreation sites and NFS trails | Public domain (US Government) | USDA Forest Service | None; retain provenance. |
| [Bureau of Land Management](https://www.blm.gov/about/data) | Recreation sites and GTLF trails | Public domain (US Government) | Bureau of Land Management | None; retain provenance. |
| [National Park Service](https://www.nps.gov/aboutus/open-data.htm) | Public trails | Public domain (US Government) | National Park Service | None; retain provenance. |
| [Parks Canada](https://open.canada.ca/en/open-government-licence-canada) | Accommodation | [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada) | Parks Canada | Attribution; do not imply endorsement. |
| [NZ Department of Conservation](https://www.doc.govt.nz/) | Campsites | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | NZ Department of Conservation | Attribution; indicate changes. |
| [OpenBeta](https://openbeta.io/) | Climbing area hierarchy, discipline totals and Mountain Project ids | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | OpenBeta contributors (courtesy) | No legal condition; keep the provenance. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/) | Climbing areas, crags and boulders | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors | Attribution; share-alike for a derived database. The climbing catalogue mixes OSM rows. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/) | Via ferrata routes, sections and grades | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors | Attribution; share-alike for a derived database. The route catalogue mixes OSM rows and grouped sections. |
| [SAT Trentino](https://www.sat.tn.it/sentieri/catasto/) | Trentino vie ferrate | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © Società degli Alpinisti Tridentini (SAT) | Attribution; share-alike for a derived database. |
| [Natural Earth](https://www.naturalearthdata.com/) | Country and region lookup | Public domain | Natural Earth | None; retain provenance. |

The basemap is [OpenFreeMap](https://openfreemap.org/) vector tiles from
OpenStreetMap data, with [Mapterhorn](https://mapterhorn.com/) terrain. The map
keeps the OpenStreetMap and OpenFreeMap attribution visible at all times, as the
ODbL and the tile provider require.

## Sources deliberately not ingested

| Source | Why |
| --- | --- |
| [Himalayan Database](https://www.himalayandatabase.com/) | The licence grants one personal copy and says the data may not be given or distributed to any other person or entity. It is a manual reference only; no peak, expedition or ascent row from it is stored or published. |
| [Camptocamp.org](https://www.camptocamp.org/) | Extracting a substantial part of its topoguide or topographic database for reuse needs prior permission from the association. Link target only. |
| [American Alpine Club / American Alpine Journal](https://publications.americanalpineclub.org/) | Copyrighted articles and route descriptions. Link target only; no bulk text is copied. |
| Mountain Project, theCrag, 27 Crags, Peakbagger | No authorized bulk access. A Mountain Project id is stored only when OpenBeta publishes one. |

These are recorded here so a later contributor does not add them by accident. A
licence that forbids redistribution is a hard stop, not a preference.

## Photographs

The sharded `src/data/place-details/` files store a thumbnail URL, the
photographer credit, the licence name and the licence URL for each image Commons
reports. The page links the credit to the file page and the licence to its deed;
an image without either is not emitted. Thumbnails are loaded from Wikimedia's
image hosts at request time, not mirrored, so the repository and the R2 bucket do
not grow.

## What the derived cells are

`src/data/ferrata/` is a derived catalogue of individual routes. Names, positions
and grades still come from the named source, and every row keeps the OSM element
id or the SAT list it came from. The catalogue is offered under the ODbL where
OSM or SAT contributes.

`public/poi/6/{x}/{y}.json` and `public/trails/7/{x}/{y}.json` are extracted,
clipped and simplified subsets of the sources above. They are not a new database
of facts: names, positions and classifications still come from the named source.
The trail merge does add derived geometry (cell clipping, Douglas–Peucker
simplification, gap splitting and deduplication) and a per-piece distance. That
derived trail database is offered under the ODbL where OSM contributes, and under
the relevant public-domain/OGL/CC terms otherwise.

If you redistribute the cells, keep this file and the per-source attribution.
ODbL share-alike applies to a publicly used derived database that mixes OSM data;
the safest way to comply is to keep the derived cells ODbL and publish the
attribution and licence notice with them.

## Adding a source

Before a new feed is added:

1. Confirm the endpoint and that the licence permits commercial reuse and
   redistribution.
2. Record `licence`, `licenceUrl`, `attribution` and `terms` in
   `src/data/sources.json`, plus a gate that fails on a truncated response.
3. Add the adapter and a manifest at `data/sources/{id}.json` with `fetched`,
   `placed`, `rejected` and `updated`.
4. Run `npm run validate`, `npm run data:coverage -- --strict` and
   `npm run trail:quality` (for trail feeds) before publishing.

This file is a practical record, not legal advice. If a source's terms change,
the registry and this table change with it.

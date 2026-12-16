# Terrane data provenance

Every published record in Terrane comes from a named public source. This file is
the index of what is in the catalogue, where each field comes from, which licence
applies, how the record was collected, whether it has been checked, and what the
check does **not** prove.

This document covers the source-admitted catalogue and the smaller
doability-gated set the app actually renders, not the private review queues. The
document was reviewed on **10 December 2026**. The underlying source snapshots
are dated **3–11 December 2026**; the exact date is repeated per dataset below.

The site is climbing-only. The Summits layer, its peak pages, the publisher
summit rosters and the world summit index were removed. The activity catalogue
(mountains and trails, caving, water, cycling, snow and ice, air sports), the
cave catalogue and the trail lines left `main` earlier. Their data, scripts and
provenance remain unchanged on the branch `backup/activity-data-2026-12-10`.

## Ground rules

- A record enters the catalogue only when its identity and a named source are
  present. A destination needs a usable point where the source supplies one;
  records the source cannot place stay explicitly unplaced. Unknown fields stay
  unknown; no elevation, coordinate, activity or access claim is invented to
  complete a record.
- A source is stored per record and linked in the UI. Aggregate counts are
  labelled as counts, not as complete inventories.
- **Identity evidence is not access evidence.** An identity match is the thing
  its name says; it is not a promise that it is open, legal, safe or currently
  usable.
- **A source match is not a field check.** The climbing, via ferrata and alpine
  layers are evidence-gated from public sources. They are not a visit, a current
  closure check or a legal-access determination.
- Facilities, rental desks, tour products, lodges, parking areas, trailheads,
  campgrounds, visitor centres and operator pages are not climbing places. Names
  that indicate them are rejected or quarantined.
- Generated data is written by the scripts in `scripts/`, never hand-edited.
  Hand-reviewed records live in explicit JSON files and keep their own sources.
- Mountain Project is linked to, never scraped. No guidebook, operator or
  route-description content is copied.
- Counts are allowed to be incomplete, but they must be honest about what they
  count. Discipline counts are membership counts, not disjoint place counts.

## Confidence vocabulary

These words are used precisely throughout the catalogue and the UI:

| Term | Meaning | Where it applies |
|---|---|---|
| **Verified** | Independent identity evidence: exact English Wikipedia title, Wikidata item within 2 km, not a settlement, and a climbing-area or climbable-landform category. | Climbing only |
| **Recorded** | OpenBeta records at least one climb somewhere under the area or a descendant. The aggregate is not a route count for the row itself. | Climbing |
| **Doability-verified** | A positive, machine-recorded exact page that names the record and confirms the climb or the route is possible, with a source URL and check timestamp. Only these records ship. | All layers |
| **Source-only** | A named climbing directory row with a numeric Mountain Project id but no recorded climb. | Climbing |
| **Quarantined** | The record failed identity, admission, access or duplicate rules. It remains in the raw source/audit shard for reproducibility but is absent from search and direct routes. | All layers |

The published climbing catalogue contains **49,652 rows**, including
**40,273 sections**. A further **222 rows are blocked** by the audit. The blocked rows stay
in the audit shard with a reason; they are not rendered. Recorded-climb rows need
at least five recorded climbs across all styles to enter the live expansion
batch; smaller rows remain in the audit with `recorded_climbs_below_minimum`.

## Source totals and shipped totals

These are the source-admission totals beside the doability-gated set the app
renders.

| Dataset | Source-admitted | Shipped | Primary source | Licence | Snapshot/check date |
|---|---:|---:|---|---|---|
| Climbing rows | **49,652** published rows | **49,652** rows, **40,273** sections | OpenBeta GraphQL API; exact Mountain Project/OpenBeta pages | CC0 1.0 | 10 Dec 2026 |
| Crag map points | **9,182** map points | **9,182** drawn | Same climbing shards | CC0 1.0 | 10 Dec 2026 |
| Via ferrata routes | **3,995** discovered | **2,028** | OpenStreetMap via Geofabrik; SAT Trentino; ten US operator pages | ODbL 1.0; operator facts quoted | 14 Dec 2026 |
| Alpine objectives | **442,506** candidates | **463** objectives, **1,331** routes | Wikidata + OpenBeta + Wikipedia | CC0 1.0 / CC BY-SA 4.0 | 9 Dec 2026 |
| Tensleep routes | **12** routes | **12** | USFS Bighorn climbing inventory | Public-domain US government data | Manual edition |
| Climbing photographs | **480** credited images | **480** shown on place pages | Wikimedia Commons | Free licences | 4–5 Dec 2026 |
| Places-tab editorial photographs | **2** files / 2 slots | **2** | Wikimedia Commons | Free licences | 5 Dec 2026 |
| Community places | Pending moderation | **0** | Contributor public URL | CC0 1.0 | On submission |

The **shipped map total** is **13,059 climbing places**:

```
10,568 crag markers + 2,028 ferrata + 463 alpine = 13,059
```

A climbing row whose only coordinate is a whole degree or has a zero decimal
keeps its page and count but gets no pin. The fold suppresses that pin, and
`validate:climbing` fails if one remains. A crag's sections keep their page and
add their styles to the crag, so the map counts each crag once.

## The gate manifest

`public/data/verification.json` is the visibility contract for every map, search,
count and detail surface. It was written by the doability verifier on **8
December 2026** and carries the climbing key set:

- `climbing` — 28,966 published climbing rows.

The climbing set is the set the client loaders and Vite check before a shard is
served. A missing or malformed manifest yields no records, not a fallback to the
source catalogue.

The verifier, its source registry and its reports were part of the activity and
cave pipeline. They now live on `backup/activity-data-2026-12-10`; the committed
manifest is the record of the last run. The aggregate report of that run is still
the provenance record for the climbing verdicts.

### Climbing admission

A climbing row is published only when it is:

1. a real climbing place with a numeric Mountain Project directory id; or
2. a row with a recorded OpenBeta climb; or
3. a hierarchy container with a published climbing child.

It must also have no known closure/private/no-access rule, must not be an obvious
test or placeholder, and must not be a lodging, restaurant, rental desk, parking
area, trailhead, campground, visitor centre or tour/guide product. A self-guided
place does not need a booking, guide, operator or fee.

The 10 December 2026 audit checked the climbing snapshot and published **49,652
rows**:

- 9,394 areas, 40,903 crags and 1,237 boulder-area rows before the hierarchy
  folds; 7,155 sub-areas, boulders and single-problem rows folded into their
  parent crags.
- 972 published roots across 31 countries.
- 222 blocked: known closure/private/no-access rows (named and inherited),
  facility/tour products, duplicate identities, synthetic source records, rows
  with no activity evidence, placeholder names and rows with a closed or
  no-access parent.
- Blocked rows stay in the shards with audit code `0`; they are not deleted. The
  client filters them before any point is drawn.

## Climbing areas

> **10 December 2026:** the app catalogue merged 7,155 sub-areas, boulders and
> single-problem rows into their parent crags and recovered 15,508 rows on an
> exact Mountain Project area id and slug from the published area sitemap. The
> app now shows **9,182** climbing map points, all **9,182** drawn. Sections
> keep their page but have no map point; their styles count on the crag. A
> near-duplicate pass merged 142 of 266 same-named points within 200 m, and the
> 360 tier-1 points with no access verdict now ship with the OSM-only badge. The
> rule and the per-reason recovery are in
> [`docs/climbing-data.md`](climbing-data.md).

| Field | Source and collection |
|---|---|
| Name, parent/child hierarchy, coordinate, source key | [OpenBeta](https://openbeta.io) public GraphQL API, `https://api.openbeta.io/` |
| Discipline totals (trad, sport, bouldering, deep-water solo, alpine, snow, ice, mixed, aid, top rope) | OpenBeta `aggregate.byDiscipline` totals under the area and its descendants |
| Mountain Project area id | OpenBeta's open dataset; used for an outbound link only |
| Identity verification | English Wikipedia title + Wikidata item within 2 km, not a settlement, categorised as a climbing area or climbable landform |
| Photograph | Wikimedia Commons, exact Wikipedia title, coordinate within 2 km |

**Collection:** `scripts/sync-climbing-spots.mjs` pages the OpenBeta `areas` query
at 500 records per request, writes 32 deterministic shards under
`data/climbing-spots/`, and runs the admission audit in the same process. The
snapshot is written only after a complete fetch and validation, so a failed or
truncated API response never erases the previous catalogue. The JSON shards are
served to the app with gzip; the meta file is generated at
`src/data/climbingSpotsMeta.ts`.

**Links and coordinates (10 December 2026 snapshot):**

- 38,573 records have a direct Mountain Project area id and link to
  `mountainproject.com/area/<id>`.
- 12,961 records carry their exact OpenBeta area page
  (`openbeta.io/area/<uuid>`). For the rows without a Mountain Project id or
  verified Wikipedia article, that page is the record's citation; no row ships
  with only a dataset id.
- 9,182 map points; every one has a mapped source coordinate and is drawn.
- 49,458 rows have a region; the rest keep the field blank rather than guessed.
- Mountain Project's published 83,635 areas mean the direct ids cover about 46%
  of its area count, not all of it. Mountain Project's terms prohibit crawling,
  so no MP page content is copied.

The 49,652 published climbing rows are location-only: no route, grade,
description or beta is imported. The 2,018 ferrata routes in `src/data/ferrata/`
and the 463 alpine objectives in `src/data/alpine/` are separate catalogue layers
inside the Climbing category; they are not part of the OpenBeta count.

### Via ferrata

**3,995** protected routes were discovered from OpenStreetMap (Geofabrik
extracts), the SAT Trentino register and ten US operator pages; **2,028** are
published, ten of them in the United States. A US row publishes only with a
point its operator page states: the route, or, under the entrance exception, the
stated start it gives (a trailhead, a parking area, the station the route starts
at or a street address). Such a row is marked as an entrance point, said in
plain words on its page and ranked below a row with a stated route point; a town
centre, a meet-up point elsewhere or a resort base the route does not start from
is held. A route is a
protected climbing line with fixed cables, ladders or rungs, not a crag and not a
route inventory under a climbing area. Each route keeps its own point, grade
where the source states one, length where the source states one, and an evidence
list. The source is OpenStreetMap (ODbL 1.0), the SAT Trentino register and, for
three US routes, the operator page. The operator page is admissible only when it
states the point; no coordinate is taken from a resort default, a town or a
meet-up point. Field rules live in `src/lib/catalogueRows.ts` and
`npm run validate:ferrata`.

### Alpine objectives

**442,506** candidate mountains and walls were screened from Wikidata, OpenBeta and
Wikipedia; **463** objectives with **1,331** documented routes are published. An
alpine objective is a mountain or wall with at least one documented first ascent.
It is not a crag and it is not a route. Fields come from Wikidata (CC0 1.0),
OpenBeta (CC0 1.0) and Wikipedia (CC BY-SA 4.0). Field rules live in
`src/lib/catalogueRows.ts` and `npm run validate:alpine`.

## Water: surf breaks

One record is one named surf break at one takeoff point. The crawl runs down a
coastal queue in `data/surfing/queue.json`: each region is tested before it may
publish, and the ledger records the counts and the status (`pending`, `done`,
`skipped`, `error`), so the next run starts at the first pending entry. The command for the next batch is
`/tmp/venv/bin/python scripts/surfing/run_queue.py --limit 8`.
`scripts/surfing/world_queue.py` builds the world queue from the Geofabrik
index: every coastal country, with large countries split by state, province,
region or federal district, and coastal countries without an extract recorded
as skipped with a reason.

The catalogue covers every region that survived the test in
`data/surfing/meta.json` (`testedRegions`); the ledger in
`data/surfing/queue.json` lists every region tested so far, with its counts and
its status. A region that held no clean break keeps an empty worksheet and a row
in that audit, so the result is on record. When a tested region keeps under three
clean breaks, its ledger row carries `thin` and a `reason` that names the counts
and the culls behind them, so a later batch does not spend another download on
it. The catalogue is offered under the ODbL.

| Layer | Records | Source | Licence | Check date |
|---|---:|---|---|---|
| Surf breaks | see `data/surfing/meta.json` | OpenStreetMap `sport=surfing` nodes (Geofabrik regional extracts) | ODbL 1.0 | 14–15 Dec 2026 |
| Named breaks | 20 records | Official tourism, city park, tourism-guide and contest pages: World Surf League event guides, Tahiti Tourisme, Visit Portugal, Surf Coast Shire, City of Gold Coast, Hello Canary Islands, Guide des Landes, Chile Travel, Indonesia Travel, Prefeitura de Saquarema, South African Tourism, Turismo de Bahía de Banderas, Explore Agadir Souss Massa and Peru Travel | Official pages; facts only, no text or images reproduced | 15–16 Dec 2026 |
| Region join | same records | geoBoundaries ADM1/ADM2 per country (districts, states, communities, departments, provinces) | ODbL 1.0, CC BY 4.0, CC BY 3.0, CC BY 3.0 IGO, CC BY 2.5, Open Government Licence – Canada 2.0, Etalab 2.0, public domain | 14–15 Dec 2026 |

**Admission.** A record needs a name, a node point, the source element URL and
a region joined from the country's official boundary file. Surf schools, shops, clubs, camps and rentals are culled by tag and
by name. Any element that also carries kitesurfing, windsurfing, diving,
freediving, swimming, snorkelling or paddling is culled. Ways and relations are
not published: a break is a point, not a beach polygon or a coastline.

**Unknown stays unknown.** The catalogue publishes name, country, region and the
point. It states no break type, swell window, wind, tide, season, difficulty,
hazard or access note unless a source states it. OpenStreetMap records carry no
such fact. Twenty named breaks are published from official tourism, city park,
tourism-guide and contest pages, and take only the facts those pages state
(five pages state a break type: three reef, one point and one beach). Their worksheets are
`data/surfing/records/official-*.json`, one per region, and the cited pages and licence notes are in
`data/surfing/sources.json`. `npm run validate:surfing` fails when a fact is
claimed from map data.

**Test before publish.** Each region is counted before it is admitted: the
number of `sport=surfing` nodes in the extract, the number inside the region's
boundary, and the number published after the cull. An empty or thin region is
recorded in the ledger and in `meta.json` with its counts, so coverage stays
honest and the region is not retried. A region is skipped when its boundary
licence is share-alike or missing, and the ledger says why. This is why the count is small: OpenStreetMap
tags surf shops, schools and clubs as `sport=surfing` far more often than it tags
a break.

**Not used in this piece.** OpenWaterAtlas (Zenodo, CC BY 4.0) is a permitted
cross-check, but its spot rows bundle third-party data, so no row is stored yet.
Copernicus Marine, Open-Meteo, GSHHG and OBIS/GBIF are accepted for a later
swell, wind, coastline and species pass. Sofar Ocean (research-only), Storm
Glass (paid keyed terms), Stormrider and SurfMap (commercial, no redistribution)
are refused, and `data/surfing/meta.json` names them so nobody thinks they were
missed.

One region is rebuilt by hand with
`/tmp/venv/bin/python scripts/surfing/import_osm.py <region-id> <extract>`. The
queue, the extract, the country and the boundary shapes of every region live in
`data/surfing/queue.json`; the boundary source of each country is added to
`data/surfing/sources.json` the first time the runner meets it, with the licence
geoBoundaries states. The refused sources stay in that same file.

## Tensleep route selection

Twelve routes across twelve normalized walls, selected from the U.S. Forest
Service Bighorn climbing inventory and placed on the official USFS Tensleep
Project Area boundary
([FeatureServer](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0)).
The selection is editorial: one route per wall, sport or trad only, no recorded
raptor or sensitive-plant note, and names and grades exactly as recorded. Each
route cites the inventory query by `globalid`. It is a curated selection, not a
complete Tensleep inventory, and Mountain Project is not a source.

## Photographs

| Surface | Images | Rule |
|---|---:|---|
| Verified climbing pages | 480 records | The exact Wikipedia title, Wikidata item within 2 km, not a settlement |
| Places tabs | 2 slots / 2 files | Editorial Commons photographs stored under `public/photos/` |

That is **480 place-photo records** plus the tab editorial set. Place
photographs stay on Wikimedia thumbnail hosts and are not mirrored. No category
illustration is used on a detail page: a place without a sourced photograph shows
no image. Credit, author, licence and the Commons file page appear wherever a
photograph is shown. Images are place photography, not access, route, condition or
safety evidence. There is no user photo upload path.

The photo-integrity checker was part of the retired activity and cave pipeline;
it lives on `backup/activity-data-2026-12-10`. It resolved every stored Commons
file title through the image-info API, checked local `/photos/` assets on disk
and HEAD-checked a small live sample.

## Review queues (not published)

- **Community places:** a signed-in contributor submits a public https source, a
  note and an explicit CC0 1.0 dedication. The record is `pending` in D1 until a
  moderator approves it; rejection publishes nothing. No exact location is
  accepted for a sensitive site.

## Freshness and checked dates

| Dataset | Snapshot/check date | Freshness limit | What is checked |
|---|---|---|---|
| Climbing spots | 10 Dec 2026 | 45 days | OpenBeta fetch; admission audit |
| Climbing verification | 5 Dec 2026 | 45 days | Wikipedia/Wikidata identity scan |
| Via ferrata | 9 Dec 2026 | Manual per harvest | OSM and SAT register; route validator |
| Alpine objectives | 9 Dec 2026 | Manual per harvest | Wikidata/OpenBeta/Wikipedia; objective validator |
| Climbing photographs | 4–5 Dec 2026 | Weekly integrity check | Commons file titles + local assets + HEAD sample |

Every place source carries a checked date where one is known. The UI marks a
source **Current** within six months, **Re-check due** from six to twelve months
and **Stale** after a year. A source without a date is **Unchecked**; no date is
invented. `npm run check:data-fresh` fails when a shipped or built tree is older
than the raw data it comes from. Datasets whose raw harvest is a working cache
(climbing hierarchy, ferrata, alpine) are printed as "not compared" with the
reason.

## Collection and refresh schedule

| Job | Schedule (UTC) | Command or workflow | Writes |
|---|---|---|---|
| Climbing spots | Manual only | `npm run sync:spots`, then `npm run climbing:build` | `data/climbing-spots/*`, audit report, meta |
| Climbing verification | Manual only | `npm run sync:climbing-verification` | `data/climbing-verification*.json` |
| Via ferrata | Manual only | `npm run ferrata:osm` / `ferrata:sat`, then `ferrata:build` | `src/data/ferrata/*` |
| Alpine objectives | Manual only | `npm run alpine:wikidata` / `openbeta` / `osm`, then `alpine:build` | `src/data/alpine/*` |
| Climbing photographs | Manual | `npm run sync:climbing-photos` | `data/climbing-photos.json`, `src/data/climbingPhotos/*` |
| Checks | Push/PR to `main` | `ci.yml` → `npm run check` | None |

Each manual refresh runs its audits, the matching validator, the full test suite
and the build before committing. A failed fetch, validation or push leaves the
previous snapshot in place. The manual refresh is deliberately not scheduled at
high frequency: Overpass, Wikidata and OpenBeta have rate limits, and a source
refresh that commits to `main` needs human review of the diff. There is no
scheduled live source refresh today.

## Commands

```bash
# Climbing
npm run sync:spots              # OpenBeta catalogue + admission audit
npm run sync:climbing-verification
npm run audit:climbing-spots    # re-run the admission audit without fetching
npm run climbing:build
npm run climbing:merge          # merge sub-areas into parent crags
npm run climbing:fold           # fold the hierarchy
npm run validate:climbing
npm run sync:climbing-photos

# Via ferrata and alpine
npm run ferrata:osm
npm run ferrata:sat
npm run ferrata:build
npm run validate:ferrata
npm run alpine:wikidata
npm run alpine:openbeta
npm run alpine:osm
npm run alpine:build
npm run validate:alpine

# Surfing (needs pyosmium and shapely in a local venv)
npm run surfing:import -- /path/to/portugal.osm.pbf
npm run surfing:build
npm run validate:surfing

# Checks
npm run check:data-fresh
npm test
npm run build
```

## Source registry

| Source | Used for | Licence | Collection/check |
|---|---|---|---|
| [Wikipedia](https://en.wikipedia.org/) | Crag and alpine articles; route descriptions | CC BY-SA 4.0 | Exact-title/API checks; source link per record |
| [Wikidata](https://query.wikidata.org/sparql) | Alpine objectives, climbing identity, Commons image ids | CC0 1.0 | SPARQL snapshots; per-record QID where present |
| [OpenBeta](https://api.openbeta.io/) | Climbing area names, hierarchy, coordinates, discipline totals, MP ids; alpine candidates | CC0 1.0 | Paginated GraphQL; admission audit |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Via ferrata routes, alpine candidates | ODbL 1.0 | Overpass/API re-fetch; exact element URL per generated record |
| [SAT Trentino](https://www.sat.tn.it/) | Via ferrata register | Publisher terms | Register snapshot; route validator |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Climbing photographs and credits | 40 free licences, mostly CC BY-SA 3.0/4.0 and public domain | Exact item/article/title checks; weekly integrity audit |
| [USFS Bighorn climbing inventory](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0) | Tensleep project boundary and twelve selected routes | Public-domain US government data | Manual editorial selection; `globalid` per route |
| [Mountain Project](https://www.mountainproject.com/about) | Outbound area links; API is credential-gated and no key is held | Linked, not imported | Direct numeric area ids; no scraping |

## What is deliberately absent

- No Mountain Project, guidebook, operator or tour content, and no scraping of
  sites whose terms prohibit it.
- No AllTrails, Komoot, Strava or social route data.
- No booking, price or availability inventory.
- No live conditions, weather, avalanche or rockfall feed.
- No legal-access determination or permission claim.
- No invented elevations, coordinates, grades or route lines.
- No user photo uploads, public profiles, ratings or comments.
- No complete-inventory claim for climbing, via ferrata or alpine objectives.
- No unpublished candidate is exposed through search or a direct route.

## File map

| File | Contents |
|---|---|
| `data/climbing-spots/*.json` | 32 climbing source/audit shards; meta in `src/data/climbingSpotsMeta.ts` |
| `data/climbing-verification.json` | Wikipedia/Wikidata verification tier |
| `data/climbing-verification-report.json` | Verification counts, coverage and samples |
| `data/climbing-audit-report.json` | Admission tiers, blocked reasons and samples |
| `src/data/climbing/areas/*.json` | Published climbing-area shards served to the app |
| `src/data/ferrata/routes/*.json` | Published via ferrata shards and catalogue |
| `src/data/alpine/objectives/*.json` | Published alpine objective shards and catalogue |
| `data/climbing-photos.json` | Photo credits and licence records |
| `src/data/tabPhotos.ts` | Editorial Places-tab photographs |
| `public/data/verification.json` | Doability manifest: the climbing key set |
| `src/data/tensleep.ts` | Twelve-route editorial selection and its place record |

## Reliability questions to settle

These are the decisions that should drive the next data pass. They are listed
here rather than spread across old plan documents.

1. **Climbing volume vs confidence.** 49,652 rows are published: recorded climbs,
   hierarchy containers and source-only rows. Is a large directory layer
   acceptable when every row is labelled, or should the public layer be narrowed
   to recorded/verified evidence? The current default is to publish the directory
   and reserve "verified" for the smaller identity tier.
2. **OpenBeta hierarchy and links.** 972 roots and 38,573 direct Mountain Project
   ids remain. The fold suppresses a whole-degree or zero-decimal point, so no
   false pin remains. Which hierarchy or link defects should block publication
   rather than merely label a row?
3. **Via ferrata and alpine growth.** 2,018 routes and 463 objectives ship. Which
   licensed register or harvest should extend them, and how should a changed
   route identity be handled without duplicating a place?
4. **Source drift.** The climbing audit reads committed snapshots. How often
   should a live re-fetch run, and which upstream failures should quarantine a
   record instead of merely opening an issue?
5. **Photographs.** 480 climbing pages have a sourced image and the rest show
   none. Is the current exact-identity bar the right trade-off, or is more
   coverage worth accepting a weaker match?
6. **Review ownership.** No reviewer is named in the repository. Who accepts,
   rejects and records the reason for a community place?
7. **Route-level data.** A route catalogue is deferred until a licensed inventory
   exists. Which guidebook or land-manager route source is approved for a pilot,
   and at what licence cost?
8. **Licensing.** The legal/licensing review is still open.

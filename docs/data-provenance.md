# Terrane data provenance

Every published record in Terrane comes from a named public source. This file is
the index of what is in the catalogue, where each field comes from, which licence
applies, how the record was collected, whether it has been checked, and what the
check does **not** prove.

This document covers the source-admitted catalogue and the smaller
doability-gated set the app actually renders, not the private review queues. The
document was reviewed on **10 December 2026**. The underlying source snapshots
are dated **3–9 December 2026**; the exact date is repeated per dataset below.

The activity catalogue (mountains and trails, caving, water, cycling, snow and
ice, air sports), the cave catalogue and the trail lines were removed from
`main` on 10 December 2026. Their data, scripts and provenance remain unchanged
on the branch `backup/activity-data-2026-12-10`.

## Ground rules

- A record enters the catalogue only when its identity and a named source are
  present. A destination needs a usable point where the source supplies one;
  records the source cannot place stay explicitly unplaced. A summit is a place,
  not an activity: it is published as a peak activity with a source-stated ascent
  route or a publisher-roster peak-bagging objective. Unknown fields stay unknown;
  no elevation, prominence, coordinate, activity or access claim is invented to
  complete a record.
- A source is stored per record and linked in the UI. Aggregate counts are
  labelled as counts, not as complete inventories.
- **Identity evidence is not access evidence.** An identity match is the thing
  its name says; it is not a promise that it is open, legal, safe or currently
  usable.
- **A source match is not a field check.** The climbing, via ferrata, alpine and
  summit layers are evidence-gated from public sources. They are not a visit, a
  current closure check or a legal-access determination.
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
| **Doability-verified** | A positive, machine-recorded exact page that names the record and confirms the climb, the route or the ascent is possible, with a source URL and check timestamp. Only these records ship. | All layers |
| **Source-only** | A named climbing directory row with a numeric Mountain Project id but no recorded climb, or a summit kept with a source record and no access verdict. | Climbing and peaks |
| **Route-stated** | A summit with a source-stated standard route (hike, scramble or mountaineering). | Peaks |
| **List-objective** | A summit on a publisher roster with no route character recorded. | Peaks |
| **Identity-only** | A summit with a name, a coordinate and a source, but no ascent activity. | Peaks |
| **Quarantined** | The record failed identity, admission, access or duplicate rules. It remains in the raw source/audit shard for reproducibility but is absent from search and direct routes. | All layers |

The climbing source snapshot contains **49,592 audited rows**, of which **28,966**
pass the doability gate. The rest stay in the audit shard with a reason; they are
not rendered. Recorded-climb rows need at least five recorded climbs across all
styles to enter the live expansion batch; smaller rows remain in the audit with
`recorded_climbs_below_minimum`.

## Source totals and shipped totals

These are the source-admission totals beside the doability-gated set the app
renders.

| Dataset | Source-admitted | Shipped | Primary source | Licence | Snapshot/check date |
|---|---:|---:|---|---|---|
| Climbing areas | **49,592** audited rows | **28,966** rows | OpenBeta GraphQL API; exact Mountain Project/OpenBeta pages | CC0 1.0 | 10 Dec 2026 |
| Crag map points | **9,182** map points | **9,182** drawn | Same climbing shards | CC0 1.0 | 10 Dec 2026 |
| Via ferrata routes | **3,985** discovered | **2,018** | OpenStreetMap via Geofabrik; SAT Trentino | ODbL 1.0 | 11 Dec 2026 |
| Alpine objectives | **442,506** candidates | **463** objectives, **1,331** routes | Wikidata + OpenBeta + Wikipedia | CC0 1.0 / CC BY-SA 4.0 | 9 Dec 2026 |
| Peak activities | **2,426** published from **6,328** source summit records (1,461 publisher-roster peak-bagging objectives + 965 route-stated Wikidata-index summits; 14 UIAA sub-summits have no published coordinate and 3,888 identity-only summits have no source-stated activity, so all 3,902 stay quarantined) | **62** verified, **2,364** source-only | 23 publisher summit rosters + Wikidata + source-stated easiest routes | Publisher terms / CC0 1.0 / CC BY-SA 4.0 | 3 Dec 2026 |
| Summit pages | **6,328** source summit records | **6,314** pages | As the peak activities | As the peak activities | 10 Dec 2026 |
| Mountain ranges | **291** derived labels | **5** | Published peak-activity range names | As the summit sources | 3 Dec 2026 |
| Tensleep routes | **12** routes | **12** | USFS Bighorn climbing inventory | Public-domain US government data | Manual edition |
| Place photographs | **5,054** credited images | **5,054** shown on place pages | Wikimedia Commons | Free licences | 4–5 Dec 2026 |
| Places-tab editorial photographs | **3** files / 3 slots | **3** | Wikimedia Commons | Free licences | 5 Dec 2026 |
| Mountain discovery queue | **1,491** qualified | **0 published** / 350 candidates | Wikidata | CC0 1.0 | 30 Nov 2026 |
| Community places | Pending moderation | **0** | Contributor public URL | CC0 1.0 | On submission |

The **shipped map total** is **17,977 places**:

```
11,663 climbing places  (9,182 crag markers + 2,018 ferrata + 463 alpine)
+ 6,314 summit pages
= 17,977
```

A climbing row whose only coordinate is a whole degree or has a zero decimal
keeps its page and count but gets no pin. The fold suppresses that pin, and
`validate:climbing` fails if one remains. A crag's sections keep their page and
add their styles to the crag, so the map counts each crag once.

## The gate manifest

`public/data/verification.json` is the visibility contract for every map, search,
count and detail surface. It was written by the doability verifier on **8
December 2026** and carries one key set per record family:

- `climbing` — 28,966 published climbing rows.
- `peak` — 62 verified peak activities.

The climbing set is also the set the client loaders and Vite check before a
shard is served. The peak set is checked in `src/data/catalogue.ts`. A missing or
malformed manifest yields no records, not a fallback to the source catalogue.

The verifier, its source registry and its reports were part of the activity and
cave pipeline. They now live on `backup/activity-data-2026-12-10`; the committed
manifest is the record of the last run. The aggregate report of that run is still
the provenance record for the climbing and peak verdicts, and the exact source
URL for a verified peak remains readable in the manifest's `sources` block.

### Climbing admission

A climbing row is published only when it is:

1. a real climbing place with a numeric Mountain Project directory id; or
2. a row with a recorded OpenBeta climb; or
3. a hierarchy container with a published climbing child.

It must also have no known closure/private/no-access rule, must not be an obvious
test or placeholder, and must not be a lodging, restaurant, rental desk, parking
area, trailhead, campground, visitor centre or tour/guide product. A self-guided
place does not need a booking, guide, operator or fee.

The 10 December 2026 audit checked **49,592 rows** and published **28,966**:

- 9,394 areas, 40,903 crags and 1,237 boulder-area rows before the hierarchy
  folds; 7,155 sub-areas, boulders and single-problem rows folded into their
  parent crags.
- 972 published roots across 31 countries.
- 223 blocked: 119 known closure/private/no-access rows (68 named plus 51
  inherited), 23 facility/tour products, 38 duplicate identities, 14 synthetic
  source records, 4 with no activity evidence, 3 placeholder names and 47 with a
  closed or no-access parent.
- Blocked rows stay in the shards with audit code `0`; they are not deleted. The
  client filters them before any point is drawn.

### Summit admission

A summit needs a specific name, a named publisher-roster or Wikidata source, and
a usable coordinate or an explicitly unknown one. A range is a derived label
shared by at least two sourced, mapped summits; it is not an independent boundary
survey.

## Peaks and summits

### Publisher summit rosters

Peak records come from **23 named publisher rosters** with **1,764 roster
entries** over **1,475 unique objectives**. A summit named by several rosters
keeps one record. Terrane does not offer a lists feature: there is no list page,
no list progress and no finisher status. A roster only establishes the summit as
a peak-bagging objective and names its facts; the record is published as an
ordinary peak activity with its own source URL.

| Roster | Summit records | Membership / rules source | Facts source |
|---|---:|---|---|
| New Hampshire 48 | 48 | [Appalachian Mountain Club](https://www.amc4000footer.org/whitemountainfourk.html), 2026 | [NH48.info](https://nh48.info/catalog), citing USGS GNIS and OpenStreetMap |
| Colorado 14ers | 58 | [14ers.com](https://www.14ers.com/14ers) | 14ers.com peak pages; NGS 2024 elevations via [5280](https://5280.com/the-revised-list-of-colorados-14000-foot-peaks-by-elevation) |
| Munros | 282 | [Scottish Mountaineering Club](https://www.smc.org.uk/hills) | [DoBIH v18](https://www.hill-bagging.co.uk/dobih/) |
| Corbetts | 222 | SMC | DoBIH v18.5 |
| Donalds | 89 | SMC | DoBIH v18.5 |
| Wainwrights | 214 | [Wainwright's Pictorial Guide](https://www.wainwright.org.uk/) | DoBIH v18.5 |
| Furths | 34 | SMC (Munro's Tables) | DoBIH v18.5 |
| Grahams | 231 | SMC (Dawson 2022 revision) | DoBIH v18.5 |
| Adirondack 46 | 46 | [Adirondack 46ers](https://adk46er.org/peaks/) | Wikipedia table citing club and USGS sources |
| Catskill 3500 | 33 | [Catskill 3500 Club](https://www.catskill3500club.org/peaks), 2021 revision | [Catskill Hiker](https://www.catskillhiker.net/Catskill35/peak_list.shtml) |
| New England 67 | 67 | AMC | [4000footers.com](http://4000footers.com/ne.shtml) elevations; USGS GNIS/Wikipedia coordinates |
| New England Hundred Highest | 100 | AMC | Wikipedia list citing AMC; USGS GNIS coordinates |
| Northeast 115 | 115 | AMC (Northeast 111 Club roster) | Reuses the New England 67, Adirondack 46 and Catskill records |
| Georgia 4,000 Footers | 32 | [Georgia Appalachian Trail Club](https://georgia-atclub.org/for-hikers/georgia-4000/) | GATC list; USGS GNIS coordinates |
| Seven Summits (Bass) | 7 | [Wikipedia: Seven Summits](https://en.wikipedia.org/wiki/Seven_Summits) | Wikipedia, CC BY-SA 4.0 |
| Seven Summits (Messner) | 7 | Wikipedia | Wikipedia |
| Volcanic Seven Summits | 7 | Wikipedia | Wikipedia and linked summit articles |
| California 14ers | 12 | Wikipedia list (14,000 ft + 300 ft prominence rule) | Wikipedia list and linked articles |
| 50 U.S. State Highpoints | 50 | [Highpointers Club](https://highpointers.org/us-highpoint-guide) | Wikipedia elevation table citing USGS and Peakbagger |
| UIAA Alpine 4000ers | 82 | [UIAA](https://www.theuiaa.org/4000-alps/) | Wikipedia list of Alps over 4,000 m |
| Seven Second Summits (Bass) | 7 | Wikipedia | Wikipedia |
| Seven Second Summits (Messner) | 7 | Wikipedia | Wikipedia |
| Eight-thousanders | 14 | UIAA recognition | Wikipedia list and linked summit articles |

Rosters are edition-based and reviewed manually at each publisher edition and at
least quarterly. A summit that several rosters name collapses onto one record.
The 50 state highpoints include named high points that are not summits (Ebright
Azimuth, Britton Hill and others); they remain the official state highpoint and
keep the published name. The Colorado roster is the 58 named fourteeners, not a
single prominence rule: 53 clear 300 feet and the Colorado Mountain Club
recognises 54 for completion. Catskill Graham and Doubletop are closed and absent;
the current 33-peak roster is the source. The UIAA roster deliberately includes
sub-summits; a sub-summit whose only published coordinate belongs to its parent
massif stays unmapped rather than being stacked on the parent point. Both
continent definitions are published side by side, one record per summit, so the
difference is visible.

### Global summit index

| Field | Source |
|---|---|
| Mountain identity, coordinate, elevation, prominence, country, range | [Wikidata](https://www.wikidata.org/), CC0 1.0, SPARQL at `https://query.wikidata.org/sparql` |
| Supporting article link and easiest-route description | English Wikipedia `easiest_route`, CC BY-SA 4.0 |
| Photograph | Wikimedia Commons; see below |

**4,853 records** across **146 countries**, snapshot checked **3 December 2026**.
Qualification requires a recorded prominence of at least **300 m**, a valid
coordinate, an elevation and a country, and excludes existing catalogue
identities by slug, name distance and proximity. The query runs in three
prominence bands (1,000 m+, 500–1,000 m, 300–500 m) because a single query over
every qualifying mountain exceeds Wikidata Query Service's 60-second limit.

The combined source summit catalogue has **6,328 objectives**. **2,426 are
published peak activities**: 1,461 publisher-roster peak-bagging objectives and
965 global-index summits with a source-stated route. The other **3,902** stay
quarantined: 3,888 identity-only global-index summits with no activity and 14
publisher-roster sub-summits with no usable coordinate. **1,228** global-index
records keep a Wikipedia easiest-route description; **965** are classified from
it: **370 hike**, **228 scramble**, **367 mountaineering**. A blank or ambiguous
description stays unknown, and only those 965 route-stated summits are published.
The 62 listed above pass the live exact-doability gate and carry the verified
badge. The other 2,364 keep their source record as source-only pages. The index is
reach, not a survey: Wikidata prominence and elevation can be community-sourced or
stale.

**291 mountain ranges** are derived labels from the published peak activities.
They group at least two sourced summits. They are not surveyed boundaries. A
range label disappears when fewer than two published peaks carry it; it is not a
separate record. Five ranges have a published range page.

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

The 28,966 published climbing rows are location-only: no route, grade,
description or beta is imported. The 2,018 ferrata routes in `src/data/ferrata/`
and the 463 alpine objectives in `src/data/alpine/` are separate catalogue layers
inside the Climbing category; they are not part of the OpenBeta count.

### Via ferrata

**3,985** protected routes were discovered from OpenStreetMap (Geofabrik
extracts) and the SAT Trentino register; **2,018** are published. A route is a
protected climbing line with fixed cables, ladders or rungs, not a crag and not a
route inventory under a climbing area. Each route keeps its own point, grade
where the source states one, length where the source states one, and an evidence
list. The source is OpenStreetMap (ODbL 1.0) and the SAT Trentino register. Field
rules live in `src/lib/catalogueRows.ts` and `npm run validate:ferrata`.

### Alpine objectives

**442,506** candidate mountains and walls were screened from Wikidata, OpenBeta and
Wikipedia; **463** objectives with **1,331** documented routes are published. An
alpine objective is a mountain or wall with at least one documented first ascent.
It is not a crag and it is not a route. Fields come from Wikidata (CC0 1.0),
OpenBeta (CC0 1.0) and Wikipedia (CC BY-SA 4.0). Field rules live in
`src/lib/catalogueRows.ts` and `npm run validate:alpine`.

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
| Summit pages | 4,574 records | Wikidata `P18`, or the English Wikipedia lead image accepted only when Commons carries the file and its title/description names the summit; a named-article match needs a coordinate within 25 km and elevation within 400 m |
| Verified climbing pages | 480 records | The exact Wikipedia title, Wikidata item within 2 km, not a settlement |
| Places tabs | 3 slots / 3 files | Editorial Commons photographs stored under `public/photos/` |

That is **5,054 place-photo records** plus the tab editorial set. Place
photographs stay on Wikimedia thumbnail hosts and are not mirrored. No category
illustration is used on a detail page: a place without a sourced photograph shows
no image. Credit, author, licence and the Commons file page appear wherever a
photograph is shown. Images are place photography, not access, route, condition or
safety evidence. There is no user photo upload path.

The summit pass considered **6,328** candidates and returned **4,585** matches
before collapsing to 4,574 credited records; 213 came from the article lead-image
tier; 43 lead images were rejected because the file names a range, a map or
another subject; 164 name matches were rejected on coordinates; 1,163 items
record no usable image.

The photo-integrity checker was part of the retired activity and cave pipeline;
it lives on `backup/activity-data-2026-12-10`. It resolved every stored Commons
file title through the image-info API, checked local `/photos/` assets on disk
and HEAD-checked a small live sample.

## Review queues (not published)

- **Mountain discovery:** a Wikidata query (CC0 1.0) returned 1,797 rows; 1,491
  qualified, 78 existing identities were excluded and **350** are in
  `data/mountain-candidates.json` as `awaiting_review`. No candidate has a public
  page. A named moderator must approve and then publish in two actions.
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
| Global summits | 3 Dec 2026 | Manual quarterly review | Wikidata prominence/coordinate qualification |
| Publisher summit rosters | Per edition | Manual per edition / quarterly | Publisher roster membership and facts |
| Photographs | 4–5 Dec 2026 | Weekly integrity check | Commons file titles + local assets + HEAD sample |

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
| Summit index and discovery queue | Manual, quarterly | `npm run sync:summits`, `npm run discover:mountains` | `data/world-summits*.json`, `data/mountain-candidates.json` |
| Photographs | Manual | `npm run sync:photos`, `npm run sync:climbing-photos` | `data/*-photos.json`, `src/data/*Photos/*` |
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

# Summits and checks
npm run sync:summits
npm run discover:mountains
npm run sync:photos
npm run check:data-fresh
npm test
npm run build
```

## Source registry

| Source | Used for | Licence | Collection/check |
|---|---|---|---|
| [Appalachian Mountain Club](https://www.amc4000footer.org/) | NH 48, New England 67, New England Hundred Highest, Northeast 115 membership and rules | Publisher terms; facts attributed | Manual per edition; source link per peak |
| [NH48.info](https://nh48.info/catalog) | NH 48 names, elevations, prominence, coordinates | Publisher terms; USGS/OSM facts | Manual; source link per peak |
| [14ers.com](https://www.14ers.com/14ers) and [5280/NGS](https://5280.com/the-revised-list-of-colorados-14000-foot-peaks-by-elevation) | Colorado 14ers membership, names, coordinates, 2024 elevations | Publisher terms; NGS public data | Manual; source link per peak |
| [Scottish Mountaineering Club](https://www.smc.org.uk/hills) | Munros, Corbetts, Donalds, Furths, Grahams membership and rules | Publisher terms | Manual per edition |
| [DoBIH](https://www.hill-bagging.co.uk/dobih/) v18/v18.5 | Heights, drops, coordinates, regions for British and Irish hills | CC BY 4.0 | Manual snapshot; edition recorded |
| [Wainwright guides](https://www.wainwright.org.uk/) | 214 Wainwright fells membership | Publisher terms | Manual per edition |
| [Adirondack 46ers](https://adk46er.org/peaks/) | ADK 46 membership | Publisher terms | Manual per edition |
| [Catskill 3500 Club](https://www.catskill3500club.org/peaks) and [Catskill Hiker](https://www.catskillhiker.net/Catskill35/peak_list.shtml) | 33 current Catskill peaks, heights, coordinates | Publisher terms | Manual; closed peaks excluded |
| [Georgia Appalachian Trail Club](https://georgia-atclub.org/for-hikers/georgia-4000/) | Georgia 4,000 membership and elevations | Publisher terms | Manual per edition |
| [Highpointers Club](https://highpointers.org/us-highpoint-guide) | 50 state highpoints membership | Publisher terms | Manual per edition |
| [UIAA](https://www.theuiaa.org/4000-alps/) | Alpine 4000ers and eight-thousanders recognition | Publisher terms | Manual per edition |
| [Wikipedia](https://en.wikipedia.org/) | Several publisher rosters, route descriptions, summit and crag articles | CC BY-SA 4.0 | Exact-title/API checks; source link per record |
| [Wikidata](https://query.wikidata.org/sparql) | Global summit index, alpine objectives, climbing identity, Commons image ids | CC0 1.0 | SPARQL snapshots; per-record QID where present |
| [OpenBeta](https://api.openbeta.io/) | Climbing area names, hierarchy, coordinates, discipline totals, MP ids; alpine candidates | CC0 1.0 | Paginated GraphQL; admission audit |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Via ferrata routes, alpine candidates | ODbL 1.0 | Overpass/API re-fetch; exact element URL per generated record |
| [SAT Trentino](https://www.sat.tn.it/) | Via ferrata register | Publisher terms | Register snapshot; route validator |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Place photographs and credits | 40 free licences, mostly CC BY-SA 3.0/4.0 and public domain | Exact item/article/title checks; weekly integrity audit |
| [USFS Bighorn climbing inventory](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0) | Tensleep project boundary and twelve selected routes | Public-domain US government data | Manual editorial selection; `globalid` per route |
| [Mountain Project](https://www.mountainproject.com/about) | Outbound area links; API is credential-gated and no key is held | Linked, not imported | Direct numeric area ids; no scraping |

## What is deliberately absent

- No Mountain Project, guidebook, operator or tour content, and no scraping of
  sites whose terms prohibit it.
- No AllTrails, Komoot, Strava or social route data.
- No booking, price or availability inventory.
- No live conditions, weather, avalanche or rockfall feed.
- No legal-access determination or permission claim.
- No invented elevations, prominence, coordinates, grades or route lines.
- No user photo uploads, public profiles, ratings or comments.
- No complete-inventory claim for climbing, via ferrata or alpine objectives.
- No unpublished candidate is exposed through search or a direct route.

## File map

| File | Contents |
|---|---|
| `src/data/catalogue.ts` | Summit records, merge and catalogue projections |
| `src/data/{nh48,co14ers,munros,corbetts,donalds,wainwrights,furths,grahams,adk46,catskills,newengland67,newengland100,georgia4000,sevenSummits,sevenSecondSummits,california14ers,stateHighpoints,uiaa4000,eightThousanders,volcanicSeven}.ts` | Publisher-roster summit source records |
| `src/data/worldSummits.ts` | Generated 4,853-record Wikidata summit index; report alongside |
| `data/world-summits.json` | Snapshot used to generate the index |
| `data/climbing-spots/*.json` | 32 climbing source/audit shards; meta in `src/data/climbingSpotsMeta.ts` |
| `data/climbing-verification.json` | Wikipedia/Wikidata verification tier |
| `data/climbing-verification-report.json` | Verification counts, coverage and samples |
| `data/climbing-audit-report.json` | Admission tiers, blocked reasons and samples |
| `src/data/climbing/areas/*.json` | Published climbing-area shards served to the app |
| `src/data/ferrata/routes/*.json` | Published via ferrata shards and catalogue |
| `src/data/alpine/objectives/*.json` | Published alpine objective shards and catalogue |
| `data/place-photos.json`, `data/climbing-photos.json` | Photo credits and licence records |
| `src/data/tabPhotos.ts` | Editorial Places-tab photographs |
| `data/mountain-candidates.json` | Private mountain review queue |
| `data/mountain-discovery-report.json` | Candidate qualification/rejection report |
| `public/data/verification.json` | Doability manifest: the climbing and peak key sets |
| `src/data/tensleep.ts` | Twelve-route editorial selection and its place record |

## Reliability questions to settle

These are the decisions that should drive the next data pass. They are listed
here rather than spread across old plan documents.

1. **Climbing volume vs confidence.** 28,966 rows are published: recorded climbs,
   hierarchy containers and source-only rows. Is a large directory layer
   acceptable when every row is labelled, or should the public layer be narrowed
   to recorded/verified evidence? The current default is to publish the directory
   and reserve "verified" for the smaller identity tier.
2. **OpenBeta hierarchy and links.** 972 roots, 38,573 direct Mountain Project
   ids remain. The fold suppresses a whole-degree or zero-decimal point, so no
   false pin remains. Which hierarchy or link defects should block publication
   rather than merely label a row?
3. **Via ferrata and alpine growth.** 2,018 routes and 463 objectives ship. Which
   licensed register or harvest should extend them, and how should a changed
   route identity be handled without duplicating a place?
4. **Source drift.** The climbing audit reads committed snapshots. How often
   should a live re-fetch run, and which upstream failures should quarantine a
   record instead of merely opening an issue?
5. **Photographs.** 5,054 place pages have a sourced image and the rest show
   none. Is the current exact-identity bar the right trade-off, or is more
   coverage worth accepting a weaker match?
6. **Review ownership.** Mountain discovery produces candidates, but no reviewer
   is named in the repository. Who accepts, rejects and records the reason?
7. **Route-level data.** A route catalogue is deferred until a licensed inventory
   exists. Which guidebook or land-manager route source is approved for a pilot,
   and at what licence cost?
8. **Licensing.** The legal/licensing review is still open.

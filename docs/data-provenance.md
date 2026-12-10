# Terrane data provenance

Every published record in Terrane comes from a named public source. This file is
the index of what is in the catalogue, where each field comes from, which licence
applies, how the record was collected, whether it has been checked, and what the
check does **not** prove.

This document covers the source-admitted catalogue and the smaller doability-gated set the app actually renders, not the private review queues.
The document was reviewed on **8 December 2026**. The underlying source snapshots
are dated **3–7 December 2026**; the exact date is repeated per dataset below.

## Ground rules

- A record enters the catalogue only when its identity and a named source are
  present. A destination needs a usable point where the source supplies one;
  the three climbing areas and fourteen source summit objectives without one
  stay explicitly unplaced. A summit is a place, not an activity: it is
  published only as a peak activity with a source-stated ascent route or a
  publisher-roster peak-bagging objective. Unknown fields stay unknown; no
  elevation, prominence, coordinate, activity or access claim is invented to
  complete a record.
- A source is stored per record and linked in the UI. Aggregate counts are
  labelled as counts, not as complete inventories.
- **Identity evidence is not access evidence.** An identity match is the thing
  its name says; it is not a promise that it is open, legal, safe or currently
  usable.
- **A source match is not a field check.** The activity, cave and summit layers
  are evidence-gated from public sources. They are not a visit, a current
  closure check or a legal-access determination.
- Facilities, rental desks, tour products, lodges, parking areas, trailheads,
  campgrounds, visitor centres and operator pages are not adventure places.
  Names that indicate them are rejected or quarantined.
- Generated data is written by the scripts in `scripts/`, never hand-edited.
  Hand-reviewed records live in explicit JSON files and keep their own sources.
- Mountain Project is linked to, never scraped. No guidebook, operator or
  route-description content is copied.
- Counts are allowed to be incomplete, but they must be honest about what they
  count. Discipline counts are membership counts, not disjoint place counts.

The old via-ferrata activity places are no longer shipped. The app draws the
2,061 routes in `src/data/ferrata/` (ODbL 1.0) and the 463 objectives in
`src/data/alpine/` (Wikidata and OpenBeta CC0 1.0, Wikipedia CC BY-SA 4.0)
beside the doability-gated set; those two catalogues are not part of the 34,088
manifest total.

## Confidence vocabulary

These words are used precisely throughout the catalogue and the UI:

| Term | Meaning | Where it applies |
|---|---|---|
| **Verified** | Independent identity evidence: exact English Wikipedia title, Wikidata item within 2 km, not a settlement, and a climbing-area or climbable-landform category. | Climbing only |
| **Recorded** | OpenBeta records at least one climb somewhere under the area or a descendant. The aggregate is not a route count for the row itself. | Climbing |
| **Doability-verified** | A positive, machine-recorded exact page that names the record and confirms the activity/visit is possible, with a source URL and check timestamp. Only these records ship. | All layers |
| **Source-only** | A named climbing directory row with a numeric Mountain Project id but no recorded climb. It is audit evidence and does not ship without a positive doability verdict. | Climbing audit |
| **Evidence-gated** | A deterministic source rule accepts the record: a specific name, usable coordinate and an activity-encoding OSM tag, or a publisher/specialist source. | Activity places, caves, summits |
| **Independent** | A named reference, encyclopaedia, specialist or official source describes the activity place. Rendered as "independent source". | Activity places |
| **Source-tagged** | OpenStreetMap maps the activity at the place (an activity tag, mapped route or via ferrata structure) and no independent source describes it. Rendered as "source-tagged (OpenStreetMap)". | Activity places |
| **Peak activity** | A named summit plus a source-stated ascent route (hike, scramble or mountaineering) or membership in a publisher roster (peak bagging). A roster states the objective, not a route character. | Peaks |
| **Quarantined** | The record failed identity, admission, access or duplicate rules. It remains in the raw source/audit shard for reproducibility but is absent from bundles, search and direct routes. | All layers |

Source-only is not counted as verified and no longer ships. The climbing source
snapshot contains 51,534 admitted rows, of which 17,342 have a positive exact
page. The rest stay in the audit shard with their reason; they are not rendered.
Recorded-climb rows need at least five recorded climbs across all styles to
enter the live expansion batch; smaller rows remain in the audit with
`recorded_climbs_below_minimum`.

## Source totals and shipped totals

These are the deterministic source-admission totals beside the doability-gated
set the app renders. **34,088 gate records** remain in the manifest: 5,027
activity places, 28,966 climbing records, 33 cave systems and 62 peak
activities. The climbing layer the map draws is **11,633 places**: 9,142 crag
points (9,109 markers on the globe), 2,061 ferrata routes and 463 alpine
objectives. The other 60,183 source
records failed the gate and are absent from every shipped surface, not
labelled and left visible.

| Dataset | Source-admitted | Shipped | Primary source | Licence | Snapshot/check date |
|---|---:|---:|---|---|---|
| Climbing areas | **51,534** | **17,342** | OpenBeta GraphQL API; exact Mountain Project/OpenBeta pages | CC0 1.0 | 7 Dec 2026; doability 8 Dec 2026 |
| Via ferrata activity places (old layer) | removed from the activity layer | **0** | OpenStreetMap + curated sources | ODbL 1.0 / source terms | 6 Dec 2026 |
| Via ferrata routes (new catalogue) | **3,985** discovered | **2,061** | OpenStreetMap via Geofabrik; SAT Trentino | ODbL 1.0 | 9 Dec 2026 |
| Alpine objectives (new catalogue) | **442,506** candidates | **463** objectives, **1,331** routes | Wikidata + OpenBeta + Wikipedia | CC0 1.0 / CC BY-SA 4.0 | 9 Dec 2026 |
| Cave systems | **502** systems / **554** entrances | **33** systems | OpenStreetMap via Cave World Map + Wikidata show caves | ODbL 1.0 / CC0 1.0 | 4 Dec 2026; doability 8 Dec 2026 |
| Peak activities | **2,426** published from **6,328** source summit records (1,461 publisher-roster peak-bagging objectives + 965 route-stated Wikidata-index summits; 14 UIAA sub-summits have no published coordinate and 3,888 identity-only summits have no source-stated activity, so all 3,902 stay quarantined) | **62** | 23 publisher summit rosters + Wikidata + source-stated easiest routes | Publisher terms / CC0 1.0 / CC BY-SA 4.0 | 3 Dec 2026; doability 8 Dec 2026 |
| Mountain ranges | **291** derived labels | **5** | Published peak-activity range names | As the summit sources | 3 Dec 2026 |
| Activity places | **27,092** (990 curated + 26,114 published generated; 12 generated quarantined) | **5,027** | Wikipedia/OSM/official curated sources + OpenStreetMap + OpenSkiData | CC BY-SA 4.0 / ODbL 1.0 / source terms | 10 Dec 2026 |
| Tensleep routes | **12** routes | USFS Bighorn climbing inventory | Public-domain US government data | Manual edition |
| Place photographs | **6,141** credited images | Wikimedia Commons | Free licences | 4–5 Dec 2026 |
| Places-tab editorial photographs | **8 distinct files / 9 slots** | Wikimedia Commons | Free licences | 5 Dec 2026 |
| Mountain discovery queue | **0 published** / 350 candidates | Wikidata | CC0 1.0 | 30 Nov 2026 |
| Community places | Pending moderation | Contributor public URL | CC0 1.0 | On submission |

The **shipped map total** is **16,560**:

```
11,633 climbing places  (9,142 crag points + 2,061 ferrata + 463 alpine)
+  5,027 activity places
+     33 caves
+     62 peak activities
= 16,806
```

The source-admission report still counts **83,842 accepted records** (including
291 derived ranges), but acceptance is not visibility. The **60,183** records
without a positive doability verdict are absent from map, search and
direct routes: 35,285 climbing areas, 22,065 activity places, 469 cave systems
and 2,364 peak activities. Every removal has a per-record reason, evidence URL
and timestamp in `data/poi-doability-prune-report.json`.

## Adventure Projects API access

A live probe on **7 December 2026** called the documented Data API endpoint for
each of the five named sources from this sandbox. No source key is present in
the repository, environment or workflows. Every endpoint returned the same
access failure; the exact request, selected response headers and response body
are committed in `data/adventure-projects-access.json`.

| Source | Documented endpoint | API response | Ingested |
|---|---|---|---:|
| Mountain Project | `/data/get-routes-for-lat-lon` | `403` · `{"success": 0, "message": "Invalid Key"}` | **0** |
| MTB Project | `/data/get-trails` | `403` · `{"success": 0, "message": "Invalid Key"}` | **0** |
| Powder Project | `/data/get-trails` | `403` · `{"success": 0, "message": "Invalid Key"}` | **0** |
| Hiking Project | `/data/get-trails` | `403` · `{"success": 0, "message": "Invalid Key"}` | **0** |
| Trail Run Project | `/data/get-trails` | `403` · `{"success": 0, "message": "Invalid Key"}` | **0** |

The official Data API pages state that public API access was deprecated in
2020 and that onX declines new key requests. The endpoints still answer, so the
missing piece is a valid credential or written permission, not a different
dataset. The **38,573** OpenBeta climbing records with a numeric Mountain
Project area id are outbound links, not API-returned POIs, and are not counted
as Mountain Project ingestion.

### Credential-ready collector

`npm run sync:adventure-projects` is a real collector, not a placeholder. It
reads one key per source from `MOUNTAIN_PROJECT_API_KEY`,
`MTB_PROJECT_API_KEY`, `POWDER_PROJECT_API_KEY`, `HIKING_PROJECT_API_KEY` and
`TRAIL_RUN_PROJECT_API_KEY`; refuses to run if none is present; queries the
documented lat/lon API in a 4-degree grid with the API's 200-mile maximum
radius; recursively splits a cell that returns the 500-record page cap; rejects
missing ids, names, coordinates or exact source URLs instead of inventing them;
and deduplicates only an exact source URL or the same normalized name at the
same activity within 50 m. It writes `data/activity-adventure-projects.json`,
then rebuilds the activity bundles. Those records are source-only until the
separate exact-doability check labels them verified.

Probe without changing anything:

```bash
npm run probe:adventure-projects
```

A keyed run (start with one source, inspect the report, then expand):

```bash
MOUNTAIN_PROJECT_API_KEY=... npm run sync:adventure-projects -- --source mountain-project
npm run verify:doability
```

A weekly collection job is feasible **only after access is granted**. It needs
five valid keys or written onX/Adventure Projects permission, plus a rate-limit
budget for the global grid (roughly 4,000 cells per source at the default
4-degree step). The collector reports request and saturation counts; it must not be
scheduled against a site whose terms forbid it.

## The eight map categories and 46 disciplines

The map legend is the primary browse unit. It has eight main categories; each
expands to the disciplines below. Counts are the source-admitted records
rendered by the app and are taken from the generated bundles and catalogue
metadata.

| Category | Category total | What the total contains |
|---|---:|---|
| Climbing | **11,633** | 9,142 crag points (9,109 drawn) + 2,061 ferrata routes + 463 alpine objectives |
| Mountains & Trails | **4,147** | 2,426 published peak activities + 1,721 hiking, trekking, scrambling, mountaineering and trail-running activity places |
| Caving | **502** | 502 public-access cave systems: 39 show caves, 459 other public-access caves and 4 guided caving records, each counted once in the cave layer |
| Paddling | **4,403** | kayaking (including whitewater), canoeing, rafting, stand-up paddleboarding and tubing activity places |
| Water | **3,412** | canyoning, surfing, scuba diving, freediving, snorkelling and open-water swimming activity places |
| Cycling & Riding | **10,462** | mountain biking, bikepacking, road and gravel cycling, horseback riding and legacy cycling routes |
| Snow & Ice | **4,607** | skiing, backcountry skiing, ski touring, snowboarding, Nordic skiing, snowshoeing and sledding |
| Air | **2,487** | paragliding and hang-gliding launch sites |

**Discipline counts rendered in the legend:**

- **Climbing (6):** Bouldering 2,872 · Single-pitch 6,603 · Multi-pitch 471 ·
  Ice 151 · Via ferrata 2,061 · Alpine 463. These are the drawn points; a crag
  with more than one style counts in each style row.
- **Mountains & Trails (7):** Hiking 876 (506 activity places + 370
  hike-classified peak activities) · Backpacking 285 · Trekking 11 · Peak
  bagging 1,461 (62 doability-verified; 1,399 not) · Scrambling 249 (21 + 228) ·
  Mountaineering 380 (13 + 367) · Trail running 1,128.
- **Caving (3):** Established show caves 39 · Public-access caves 459 ·
  Established guided caving 4. These are the same 502 cave systems, split by
  their audit class; the caving view counts each system once.
- **Paddling (5):** Kayaking 3,792 · Canoeing 555 · Rafting 5 · Tubing 51 ·
  Stand-up paddleboarding 7.
- **Water (6):** Canyoning 21 · Surfing 299 · Scuba diving 1,196 ·
  Freediving 1 · Snorkeling 4 · Open-water swimming 1,892.
- **Cycling & Riding (6):** Mountain biking 2,243 · Gravel cycling 20 ·
  Road cycling 9 · Bikepacking 23 · Horseback riding 4,660 ·
  Cycling routes 3,559.
- **Snow & Ice (9):** Skiing 1,500 · Backcountry skiing 10 · Ski touring 800 ·
  Snowboarding 500 · Splitboarding 0 · Cross-country skiing 1,200 ·
  Snowshoeing 73 · Winter mountaineering 0 · Sledding 1,086.
- **Air (2):** Paragliding 2,484 · Hang gliding 3.

These are the counts each category legend renders. Thirteen hiking, two
backpacking, three surfing, one snowshoeing and one sledding membership are
cross-listed under another primary category; the source-wide membership totals
in the table below are 519, 287, 302, 74 and 1,087. The 29,089 activity places
are still counted once.

There are **46 disciplines** in the taxonomy. **44 currently have at least one
published record**; two are honest empty slots. Discipline counts overlap:
a climbing area can carry sport, trad and bouldering at once; a trail can be
hiking and backpacking; a river can be kayaking and whitewater; a snow record
can be skiing and ski touring. Do not add the discipline counts to get unique
places.

The source records now use **34 activity ids**. The 2026-12 expansion added
`canoeing`, `rafting`, `stand-up-paddleboarding`, `canyoning`, `freediving`,
`snorkeling`, `open-water-swimming`, `trekking`, `scrambling`, `mountaineering`,
`trail-running`, `paragliding`, `hang-gliding`, `backcountry-skiing`,
`road-cycling` and `gravel-cycling`; bikepacking was reclassified from routes
already named as bikepacking. The current taxonomy folds the legacy ids
into 46 disciplines:

- `whitewater` → **kayaking** (whitewater is a kayaking subtype)
- `alpine-skiing` → **skiing**
- `horse-riding` → **horseback-riding**
- `cycling` → **cycling-routes** (legacy until surface/discipline is recorded)

The aliases are read-only migration shims, not duplicate places. The caving
category is a view of the cave catalogue: each of its 502 systems carries
exactly one caving discipline (39 show caves, 459 other public-access caves
or 4 guided caving records), so the counts add up once and are not added again
to the activity total. Bikepacking is a primary discipline for routes whose own name says so,
not a second copy of the cycling record.

## Doability verification

The admission gate above decides whether a record is structurally publishable.
The doability gate is a second, live check that decides whether it may appear as
a **doable activity** in the client. Run it with:

```bash
npm run verify:doability
```

The source registry (`scripts/lib/doability-registry.mjs`) accepts only exact,
live outbound pages:

- government / land-manager pages (NPS, USFS, BLM, state and national agencies);
- exact Recreation.gov listings (never the search page);
- exact Mountain Project / Hiking Project / MTB Project / Trail Run Project /
  Powder Project area or trail pages;
- exact specialist records for the activity (for example Flightlog, Winterrodeln,
  Dive Links, SchweizMobil, Ravel, Fietssnelwegen, Polish ski register);
- exact operator/destination websites.

Wikipedia, Wikidata, OpenStreetMap, generic search links and client-rendered map
shells are identity evidence only. They never verify doability. Adventure
Projects pages are checked as outbound URLs only. The five Data API endpoints
are probed separately; without a key they answer `403 Invalid Key`, and no API
record enters the catalogue. See the access section above.

The run writes:

- `data/poi-doability-verdicts.json` — one verdict per record, with source URL,
  source class and check timestamp (ignored by git when large; uploaded by the
  weekly workflow);
- `data/poi-doability-evidence.json` — the committed compact evidence map for
  exactly the shipped records (id, source URL, timestamp and source class);
- `data/poi-doability-report.json` and `.md` — totals, per-discipline counts,
  failure reasons and source classes;
- `data/poi-doability-prune-report.json` — every removed record with id, type,
  reason, evidence URL and timestamp;
- `data/poi-shipped-report.json` — the shipped-gate self-check;
- `public/data/verification.json` — the gate manifest. It is the visibility
  contract for every map, search, count and detail surface.

Checks are cached for seven days in `data/doability-cache.json` (a URL cache;
a cold checkout seeds it from `data/poi-doability-evidence.json`),
not committed). A second run reuses fresh verdicts; `--force` rechecks every
accepted URL. Summit candidates also get a page-title identity check cached in the same file, so a shared park, massif or roundup page cannot verify an unrelated
peak. The 8 December 2026 recheck evaluated **84,644** records and shipped
**22,626** (5,189 activities, 17,342 climbing areas, 33 caves, 62 peak
activities); it made 5,196 live checks and reused 19,824 cached checks. The
recheck recovered 1,681 climbing areas, all previously `source_blocked`, plus
10 activity places and 2 peak activities. The climbing expansion has now added
13,829 verified areas from 14,980 recorded-climb candidates; 1,342 climbing
candidates still hit a rate limit and stay rejected for the next weekly retry.
A cache-warm weekly rerun uses 0 live requests and reuses all 25,020 checks
with the same shipped manifest. The 2,364 unshipped peak activities break down as 2,176 with no
eligible source, 70 whose candidate page was not a doability page, 46 blocked,
35 identity-only, 30 name-mismatched, 5 search-only, 1 unreachable and 1 dead.
They are absent from the peak layer. The 3,888 identity-only summits never
enter it and are counted separately in the source-admission report.
A summit that a publisher roster names is an ordinary peak record with its own
source URL; it is published only when it passes the same doability gate as every
other peak activity. The operator weekly
command is:

```bash
npm run curate:weekly
```

It harvests review-only candidates, runs the incremental doability check, and
writes `artifacts/weekly-curation-summary.json` plus
`artifacts/activity-curation-harvest.json` and
`artifacts/activity-curation-report.json`. Search, metadata and source-check
responses are cached in `data/activity-curation-cache.json`; an immediate rerun
reuses 34 search hits, 577 metadata hits and 1 source-check hit with 0 network
phases. It never auto-approves a candidate; the scheduled workflow commits only
the verified app payloads after the regression guard passes.

## Verification gate and admission rules

The deterministic catalogue-wide gate is:

```bash
npm run verify:pois -- --fail-on-regression
```

It reads the committed snapshots, applies the same rules the app uses, rewrites
the activity bundles from accepted records, and writes:

- `data/poi-verification.json` — per-record verdicts (ignored by git because it
  is large; the weekly workflow uploads it as an artifact).
- `data/poi-verification-report.json` — totals, reasons, samples and regressions.

The last report (gate re-run 10 Dec 2026; source snapshots 3–9 Dec) covers
**157,178 source records**, publishing **82,265** and quarantining **74,913**:

| Group | Seen | Source-admitted | Quarantined |
|---|---:|---:|---:|
| Climbing | 49,653 | 49,430 | 223 |
| Activities | 27,104 | 27,092 | 12 |
| Caves | 71,278 systems | 502 | 70,776 |
| Peaks | 6,328 | 2,426 | 3,902 |
| Ranges | 291 | 291 | 0 |
| Via ferrata | 2,061 | 2,061 | 0 |
| Alpine | 463 | 463 | 0 |
| **Total** | **157,178** | **82,265** | **74,913** |

The via ferrata and alpine catalogues are read from their committed shards
through the same row rules as their client loaders, so their published rows are
part of the totals and a broken shard fails the gate. Each one is spot-checked
against a source page (`via-ferrata-ivano-dibona` at its OpenStreetMap way,
`denali` at its Wikipedia and Wikidata record). Their field rules stay in
`validate:ferrata` and `validate:alpine`; this gate does not re-derive them.

Doability is a separate gate. Its shipped counts live in
`public/data/verification.json`, and the source-admission numbers above are not
the same measure.

### Baseline for `--fail-on-regression`

The committed report is the baseline. The 10 Dec 2026 report also repairs a stale
baseline: the previous totals (88,886 published / 163,806 seen / 74,920
quarantined) did not match that report's own categories (81,738 / 156,651 /
74,913), because a totals block survived a later category-only run.

The published total therefore falls by 6,621 overall, and no place is lost
silently: **7,148** is the correction of the stale total, **1,997** is the removal
of the old via-ferrata activity rows (1,855 OpenStreetMap rows and 142 curated
places), and **2,524** comes back from the two new catalogues (2,061 via ferrata
routes and 463 alpine objectives). Quarantines did not rise.

The gate is **deterministic source triage**, not a field visit, legal-access
check, route guide or safety rating. Its limitations are printed in the report
and repeated in the relevant sections below.

### Climbing admission

A climbing row is published only when it is:

1. a real climbing place with a numeric Mountain Project directory id; or
2. a row with a recorded OpenBeta climb; or
3. a hierarchy container with a published climbing child.

It must also have no known closure/private/no-access rule, must not be an
obvious test or placeholder, and must not be a lodging, restaurant, rental desk,
parking area, trailhead, campground, visitor centre or tour/guide product.
A self-guided place does not need a booking, guide, operator or fee.

The current admission audit (source 7 Dec 2026; re-run 8 Dec 2026) checked
**52,627 source rows** and published **51,534**:

- **9,394 areas**, **40,903 crags**, **1,237 boulder-area rows**.
- **972 published roots** across **31 countries**.
- **1,093 blocked**: 119 known closure/private/no-access rows (68 named plus 51
  inherited), 23 facility/tour products, 38 duplicate identities, and 913
  no-activity, placeholder or synthetic rows.
- Blocked rows stay in the shards with audit code `0`; they are not deleted.
  The client filters them before any point is drawn.

### Cave admission

A cave system is published only when it has:

- a specific, non-generic name;
- a stable OSM element or Wikidata/Wikipedia identity;
- positive public-access evidence: Wikidata show-cave class **Q2232001** or
  explicit visitor text (show cave, guided tours, open to the public, entrance
  fee, visitor centre, illuminated cave, installed walkways).

Opening hours, a website, a wheelchair tag or a nearby entrance are **not**
access evidence. An explicit closure or restriction overrides everything.
Sensitive, closed and uncertain groupings stay suppressed.

### Activity admission

A published activity place needs:

- a specific place name, not a tag token or generic feature class;
- at least one supported activity;
- a usable, non-zero coordinate;
- activity evidence: an OpenStreetMap tag that directly encodes the activity for
  generated records, or a Wikipedia/official/specialist source for curated
  records;
- no facility, business, generic-name or duplicate-identity match.

A generated record is never treated as a field check. The page states that
access and conditions must be checked.

### Summit admission

A summit needs a specific name, a named publisher-roster or Wikidata source, and a
usable coordinate or an explicitly unknown one. A range is a derived label
shared by at least two sourced, mapped summits; it is not an independent
boundary survey.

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

Rosters are edition-based and reviewed manually at each publisher edition and
at least quarterly. A summit that several rosters name collapses onto one
record. The 50 state highpoints include named high points that are not summits
(Ebright Azimuth, Britton Hill and others); they remain the official state
highpoint and keep the published name. The Colorado roster is the 58 named
fourteeners, not a single prominence rule: 53 clear 300 feet and the Colorado
Mountain Club recognises 54 for completion. Catskill Graham and Doubletop are
closed and absent; the current 33-peak roster is the source. The UIAA roster
deliberately includes sub-summits; a sub-summit whose only published coordinate
belongs to its parent massif stays unmapped rather than being stacked on the
parent point. Both continent definitions are published side by side, one record
per summit, so the difference is visible.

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
description stays unknown, and only those 965 route-stated summits are
published. The 62 listed above pass the live exact-doability gate and carry the
verified badge. The index is reach, not a survey: Wikidata prominence and
elevation can be community-sourced or stale.

**291 mountain ranges** are derived labels from the published peak activities.
They group at least two sourced summits. They are not surveyed boundaries and
are excluded from the map's "All outdoor places" total. A range label disappears
when fewer than two published peaks carry it; it is not a separate record.

## Climbing areas

> **10 December 2026:** the app catalogue merged 7,155 sub-areas, boulders and
> single-problem rows into their parent crags and recovered 15,508 rows on an
> exact Mountain Project area id and slug from the published area sitemap. The
> app now shows **9,142** climbing map points, **9,109** of them drawn. Sections keep their page but
> have no map point; their styles count on the crag. A near-duplicate pass
> merged 142 of 266 same-named points within 200 m, and the 360 tier-1 points
> with no access verdict now ship with the OSM-only badge. The source-admission figures below describe the 7 December snapshot
> before those passes. The rule and the per-reason recovery are in
> [`docs/climbing-data.md`](docs/climbing-data.md).

| Field | Source and collection |
|---|---|
| Name, parent/child hierarchy, coordinate, source key | [OpenBeta](https://openbeta.io) public GraphQL API, `https://api.openbeta.io/` |
| Discipline totals (trad, sport, bouldering, deep-water solo, alpine, snow, ice, mixed, aid, top rope) | OpenBeta `aggregate.byDiscipline` totals under the area and its descendants |
| Mountain Project area id | OpenBeta's open dataset; used for an outbound link only |
| Identity verification | English Wikipedia title + Wikidata item within 2 km, not a settlement, categorised as a climbing area or climbable landform |
| Photograph | Wikimedia Commons, exact Wikipedia title, coordinate within 2 km |

**Collection:** `scripts/sync-climbing-spots.mjs` pages the OpenBeta `areas`
query at 500 records per request, writes 32 deterministic shards under
`data/climbing-spots/`, and runs the admission audit in the same process. The
snapshot is written only after a complete fetch and validation, so a failed or
truncated API response never erases the previous catalogue. The JSON shards are
served to the app with gzip; the meta file is generated at
`src/data/climbingSpotsMeta.ts`.

**Checked:** source 7 December 2026, audit re-run 8 December 2026. **52,627
source records** checked; **51,534 published**:

- **9,394 areas**, **40,903 crags**, **1,237 boulder-area rows**.
- **972 published roots** across **31 countries**.
- **626 independently verified** (628 verification identities; two were
  duplicate copies suppressed by the identity rule): 71 from climbing-area
  Wikipedia categories, 557 from landform categories. The full verification
  scan checked all **52,225 mapped records** (44,667 distinct names, 9,038 exact
  title hits, 925 identity candidates); `remainingMapped: 0`, `scanMode: full`.
- **47,330 with recorded climb evidence** (OpenBeta aggregate under the area or
  a descendant). This measure overlaps the verified set (466 of the 626 have a
  recorded climb); it is not an exclusive tier and is not added to the 626.
- **180 hierarchy containers** whose activity exists only in a child.
- **4,024 source-only**: a numeric Mountain Project directory id or an active
  hierarchy container with no recorded climb total on the row itself. They stay
  published because a missing aggregate is a data gap, not proof that the crag
  does not exist. The page states the gap and does not call them verified.
- **1,093 blocked**: 119 known closure/private/no-access rows (68 named plus 51
  inherited from a parent), 23 facility/tour products, 38 duplicate identities
  (the same normalized name at the same point across hierarchies) and 913
  no-activity, placeholder or synthetic rows. Blocked rows remain in the shards
  with audit code `0`.

**Links and coordinates:**

- **38,573** records have a direct Mountain Project area id and link to
  `mountainproject.com/area/<id>`.
- **12,961** records carry their exact OpenBeta area page
  (`openbeta.io/area/<uuid>`). For the **12,680** without a Mountain Project id
  or verified Wikipedia article, that page is the record's citation; no row
  ships with only a dataset id. The **626** verified rows cite their Wikipedia
  article, and **12,680** cite the OpenBeta page.
- **51,310 mapped**, **221 whole-degree source defaults**, **3 missing points**.
  The 224 unusable points keep their pages and hierarchy but are not placed on
  the globe or used for distance.
- **51,435 have a region**; 99 stay blank.
- **47,327 have at least one recorded style**; 4,207 keep the style blank rather
  than guessed.
- Mountain Project's published 83,635 areas mean the direct ids cover about 46%
  of its area count, not all of it. Mountain Project's terms prohibit crawling,
  so no MP page content is copied.

The 51,534 climbing areas are location-only: no route, grade, description or
beta is imported. The 2,061 ferrata routes in `src/data/ferrata/` and the 463
alpine objectives in `src/data/alpine/` are separate catalogue layers inside
the Climbing category; they are not part of the 51,534 OpenBeta count.

## Caves

| Field | Source and collection |
|---|---|
| Entrance identity, name, coordinate, OSM element id, country | [OpenStreetMap](https://www.openstreetmap.org/copyright) `natural=cave_entrance`, read from [Cave World Map](https://caveworldmap.com)'s static GeoJSON extract |
| Website, Wikipedia, Wikidata, operator, opening hours, phone, address, wheelchair, capacity | OSM tags where present |
| Public-access evidence and missing show caves | Wikidata show-cave class [Q2232001](https://www.wikidata.org/wiki/Q2232001), CC0 1.0, via SPARQL |
| Photograph | Wikimedia Commons via the exact Wikidata item or Wikipedia article |

**Collection:** `scripts/sync-caves.mjs` downloads three public GeoJSON files:

```
https://caveworldmap.com/data/points.core.geojson
https://caveworldmap.com/data/points.rest.geojson
https://caveworldmap.com/data/points.rest.1.geojson
```

It groups entrances into cave systems, writes 32 shards under `data/caves/` and
regenerates `src/data/cavesMeta.ts`. `scripts/sync-cave-access.mjs` separately
queries Wikidata for every item of class Q2232001 and stores
`data/cave-access.json`; `scripts/audit-caves.mjs` joins the two and applies the
access rule. Both snapshots are written only after complete downloads.

**Checked:** 4 December 2026. The raw catalogue is **72,951 entrances**:
**72,892 OSM entrances** plus **59 Wikidata show caves** the extract lacked,
grouped into **71,278 source systems** across **217 countries**. **52,033** are
named, **64,900** have an OSM element id and **64,959** have at least one link.
**2,744** have direct visitor data and **1,244** are multi-entrance systems.

The audit classes:

| Class | Systems | Entrances |
|---|---:|---:|
| Verified destination | 1,306 | 1,336 |
| Verified cave | 40,602 | 41,918 |
| Needs review | 7,317 | 7,505 |
| Invalid name/feature | 22,038 | 22,175 |
| Sensitive | 15 | 17 |
| Duplicate | 0 | 0 |

These are the cave audit's internal access classes. “Verified” here means the
access rule was satisfied, not the climbing identity tier used elsewhere.

Access is never inferred from opening hours, a website, a wheelchair tag or a
nearby entrance. **503 systems / 556 entrances** are access-open, **70,767 /
72,386** have no access evidence and **8 / 9** are explicitly closed. The
published set is **502 systems / 554 entrances across 57 countries**: 39 from the
audit's verified-destination class, 459 from its verified-cave class and 4 from
its guided-caving class. One open record is suppressed because its name is not
a cave.

Of **547** Wikidata show caves, **435** link to an OSM entrance, **59** are added
as their own records, **38** stay unresolved at 100 m–2 km rather than merged on
a guess, **8** park/reserve/cemetery/memorial items are excluded, and **7** have
no usable coordinate or match.

The catalogue is an index, not a survey: no length, depth, difficulty, route or
interior description, and no current opening check. A show cave can close for
bats, weather, maintenance or land-management reasons.

## Activity places

Two source files are merged into one place-first catalogue with a page at
`/activities/:slug`:

- `data/activity-places.json` — **1,132 hand-reviewed places**.
- `data/activity-osm-places.json` — **27,969 generated source places**.
- `data/activity-meta.json` — generated counts, category membership and curated
  slug lists used by the client.

The build gate publishes **29,089** places: **1,132 curated + 27,957 generated**.
Every published place carries an evidence label: **862 independent** (a named
reference, encyclopaedia, specialist or official source describes the place)
and **28,227 source-tagged** (OpenStreetMap maps the activity there). The label
is rendered on the place page; neither class is called verified without
independent evidence. The other **12 generated records** are quarantined with a reason. There are
**141 countries**, **34 recorded activity ids**, **29,974 activity memberships**
and **29,089 primary places**.

The client payloads are regenerated as four L2 slug-hash chunks per category at
`public/data/activity/<group>/<0-3>.json`, with the compact map-only mirror at
`public/data/activity/map/<group>/<0-3>.json`, plus `index.json` and
`search.json`. The eight categories remain the map/toggle units; opening one
loads its four chunks in parallel, and a detail route loads only the chunk its
slug hashes to. The source activity ids stay in the records so provenance is not
rewritten.

### Trail geometry

`public/data/activity/trails.json` adds a clickable line to **1,407** published
activity places in this snapshot (510 mountains/trails, 297 cycling/riding and
600 snow/ice; 149,000 simplified points). It is not another POI count: one trail
record points at the same place slug as its point. `data/activity-trails-meta.json`
carries the small counts used by the Data page, and
`data/activity-trails-report.json` records selection limits and the 20 OSM
elements that returned no drawable geometry.

- **Source:** OpenStreetMap ways and relations, ODbL 1.0. Every line keeps its
exact `https://www.openstreetmap.org/{way|relation}/{id}` audit URL.
- **Selection:** all published hiking routes up to the cap, plus a stable
hash sample of trail-running and mountain-biking routes and ski/snow runs. The
caps are collection limits, not claims of completeness; `coverage.byTarget`
records eligible, selected and limit per discipline.
- **Geometry:** OSM member ways are stitched end to end, simplified with a
point budget, and stored as lon/lat lines. The displayed distance is measured on
the unsimplified OSM geometry, not on the drawing.
- **Difficulty:** only from `piste:difficulty`, `mtb:scale` or `sac_scale`; an
unrecorded grade stays `unknown` rather than being inferred.
- **Long-distance route:** the Appalachian Trail is one route assembled from the
14 OSM state relations (3,406 km), not fourteen state-shaped POIs. It has a page
at `/trails/appalachian-trail` and is excluded from POI counts.
- **Adventure Projects:** Mountain Project, Hiking Project, MTB Project, Trail
  Run Project and Powder Project are outbound search links. Their Data API is
  deprecated and credential-gated: the documented endpoints return `403 Invalid
  Key` without a key, and this build holds no key. No record, description,
  photograph or line is copied or scraped. The credential-ready collector is
  documented above; it never fabricates a record or substitutes another source.

The weekly quality workflow runs `npm run verify:trails` on the committed
snapshot. A live refresh is `npm run sync:trails`; it fetches route relations
from the OSM API (Overpass mirrors repeatedly time out on a few very long
routes), fetches way-based ski runs from Overpass, caches every element under
`/tmp/terrane-activity-trails`, and can raise a cap without a schema change.

### Hand-reviewed records: 1,132

| Field | Source and check |
|---|---|
| Identity, coordinate, country, region, summary, `editorial` flag, access caveat | Editor, from the primary source and the linked record |
| Primary evidence | **860** English Wikipedia references (**857 unique articles**), **270** named OpenStreetMap elements and **2** official public pages |
| Licence | Wikipedia CC BY-SA 4.0; OpenStreetMap ODbL 1.0; official pages under their own terms, linked only |
| Checked | 5 December 2026 |

Each record's identity, coordinate and activity claim was reviewed against the
cited page. That does not make every description editorial: **47 records carry
`editorial: true`** and a human-written summary. The other **1,085** hand-reviewed
records still use a template-generated orientation sentence, so their pages
label it as a source note. Wikipedia text is not copied.

### Generated records: 27,969 source / 27,957 published

All generated records start from a named OpenStreetMap feature or relation.
Each record keeps the exact OSM element URL as its audit source. **3,439** ski
runs were newly selected from the OpenSkiData CSV and re-fetched from the OSM
API; the rest of the snow layer comes from existing OSM piste records.

| Source id | OSM query / evidence | Published discipline (final count) |
|---|---|---:|
| `whitewater` | `nwr["whitewater"]["name"]`, or `nwr["waterway"="rapids"]["name"]` | Kayaking **3,792** (whitewater folded into kayaking) |
| `canoe` | `relation["route"="canoe"]["name"]` | Canoeing **555** |
| `rafting` | `nwr["sport"="rafting"]["name"]` | Rafting **5** |
| `sup` | `nwr["sport"="stand_up_paddling"]["name"]` | Stand-up paddleboarding **7** |
| `tubing` | `nwr["sport"="tubing"]["name"]` | Tubing **51** |
| `surfing` | `nwr["sport"="surfing"]["name"]` | Surfing **302** total (299 primary) |
| `scuba-diving` | `nwr["sport"="scuba_diving"]["name"]` | Scuba diving **1,196** |
| `canyoning` | `nwr["sport"="canyoning"]["name"]` | Canyoning **21** |
| `freediving` | `nwr["sport"~"^(freediving|free_diving)$"]["name"]` | Freediving **1** |
| `snorkeling` | `nwr["sport"~"^(snorkeling|snorkelling)$"]["name"]` | Snorkeling **4** |
| `open-water-swimming` | `nwr["leisure"="swimming_area"]["name"]` | Open-water swimming **1,892** |
| `hiking` | `relation["route"="foot"]["network"~"^(iwn|nwn)$"]["name"]` | Hiking **519** total (506 primary in Mountains & Trails), Trekking **11** (international routes) |
| `backpacking` | the same foot routes, for overnight travel | Backpacking **287** total (285 primary) |
| `trail-running` | `relation["route"="running"]["name"]` | Trail running **1,128** |
| `scrambling` | foot/hiking routes with `sac_scale=alpine_hiking` (T5) | Scrambling **21** |
| `mountaineering` | foot/hiking routes with `sac_scale=demanding_alpine_hiking` or `difficult_alpine_hiking` (T6) | Mountaineering **13** |
| `alpine-skiing` | OpenSkiData `piste:type=downhill`, re-fetched from OSM | Skiing **1,500** |
| `backcountry-skiing` | `nwr["piste:type"="backcountry"]["name"]` | Backcountry skiing **10** |
| `snowboarding` | `piste:type=snow_park`, re-fetched from OSM | Snowboarding **500** |
| `ski-touring` | `piste:type=skitour`, re-fetched from OSM | Ski touring **800** |
| `cross-country-skiing` | `piste:type=nordic`, re-fetched from OSM | Cross-country skiing **1,200** |
| `snowshoeing` | `relation["route"="snowshoe"]["name"]` | Snowshoeing **74** total (73 primary) |
| `sledding` | `nwr["piste:type"="sled"]["name"]` | Sledding **1,087** total (1,086 primary) |
| `horse-riding` | `relation["route"="horse"]["name"]` | Horseback riding **4,660** |
| `mountain-biking` | `relation["route"="mtb"]` with a named national/regional network | Mountain biking **2,243** |
| `cycling` | `relation["route"="bicycle"]["network"~"^(icn|ncn)$"]["name"]` | Cycling routes **3,559** (legacy); road **9** where `surface` is paved |
| `cycling-gravel` | named bicycle routes with a gravel or unpaved `surface` | Gravel cycling **20** |
| `cycling` / `mountain-biking` names | a bicycle or MTB route whose own name contains “bikepacking” | Bikepacking **23** (the same records keep their cycling or MTB membership) |
| `paragliding` | `nwr["sport"="paragliding"]["name"]` and named free-flying takeoff nodes | Paragliding **2,484** |
| `hang-gliding` | `nwr["sport"="hang_gliding"]["name"]` | Hang gliding **3** |

The final counts in the right-hand column are the app's folded discipline
counts, after curated records, aliases and quarantine. They are not the raw OSM
query counts.

**Source collection:** `scripts/sync-activity-pois.mjs` queries Overpass through
`https://maps.mail.ru/osm/tools/overpass/api/interpreter` with
`https://overpass-api.de/api/interpreter` as the fallback, using a named
`user-agent` and cached responses under `/tmp/terrane-activity-pois`. Country
and region labels come from Natural Earth 1:50m countries and 1:10m admin-1
boundaries:

```
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
```

Natural Earth is a label source, not activity evidence. It is public domain.

Ski runs use the OpenSkiData CSV:

```
https://tiles.openskimap.org/csv/runs.csv
```

A CSV row is a candidate, never a published place. Every selected row is
re-fetched from the OSM API and accepted only when the element still exists,
still carries the expected `piste:type`, still has a usable name, and is not
private, closed or a facility. The OSM element is the audit source; the
OpenSkiMap object page is a specialist reference.

### What the generator rejects

- facility tags (`amenity`, `building`, `shop`, `office`, `craft`, `harbour`,
  `marina`), facility leisure values, water towers and slipways;
- pools and indoor baths mapped as swimming areas (`swimming pool`, `lido`,
  `ujula`, `uimahalli`, `Freibad`, `Schwimmbad`, `piscine`);
- free-flying landing fields and training slopes, and sites whose name records
  that they are closed or out of use (“ikke i bruk”, “stengt”, “nicht in
  Betrieb”);
- distance-only, class-only and venue-only names (“1 km”, “10 km”, “Bコース”,
  “Laufstrecke”, “Finnenbahn”, “Aire de décollage”, “Badestelle”);
- accommodation and activity-business names (lodge, hotel, hostel, resort,
  campground, chalet, guest centre, surf/dive/kite/paddle school or shop,
  riding school or stable, club, tours, guide service and common German, French
  and Dutch equivalents), using shared rules in
  `scripts/lib/activity-name-rules.mjs`;
- proposed, construction, abandoned, disused, razed, demolished and removed
  features;
- access points, numeric-only names, route-code-only names, Wikidata ids
  (`Q…`), generic names and editorial placeholders;
- duplicate names at the same location, and the same normalized name within
  2 km (duplicate sections of one feature or route); same-named runs in
  different ski areas are distinct;
- indoor ski halls, sports centres, buildings and stations that carry a piste
  tag on the facility rather than on an outdoor run;
- points with no country polygon match or a 0,0 coordinate.

Scuba diving is filtered more strictly: `tourism` and `leisure` elements are
excluded, so underwater artworks, dive shops, dive centres and pool training
sites do not enter. Horse riding excludes riding schools and stables. The new
sports follow the same rule: freediving schools and apnea centres, rafting
operators, paragliding schools and hang-gliding clubs are businesses, not
destinations. That is why the freediving and hang-gliding layers are so small:
the tags exist, but most named elements are venues. The published scuba set is
**1,196** named dive sites; horseback riding is **4,660** named `route=horse`
routes.

### Catalogue-wide verification

`node scripts/scan-activity-catalogue.mjs` scans every activity source record
for facility/business names, malformed names, duplicate slugs and source URLs,
same-name same-activity near-duplicates within 2 km, and country-polygon
mismatches. Final published state: **0 facility/business names, 0 malformed
names, 0 duplicate slugs, 0 duplicate source URLs and 0 same-activity
near-duplicates** across **29,101 source records** (29,089 published; 12
quarantined). The scan reports **41 border-country labels** and **60 off-shore
or no-polygon points** separately; neither is a duplicate identity. For every
off-shore point, the nearest country matches the assigned country (maximum
nearest distance 59.5 km), so they are documented coastal exceptions.

The independent live sample (`npm run verify:activities -- --target 300`)
follows stored OSM element links and re-fetches the current tags. Last result:
**300 sampled, 300 passed, 0 issues**, across 33 sampled source activities and
all six continents with records. The full audit separately re-fetches every
primary source: **29,101 source records valid, 0 flagged**, resolved through
860 Wikipedia-sourced records (857 unique articles), 28,239 OSM elements and
2 official pages.

The **12 quarantined generated records** are: 6 generic feature names (dive
sites, islands and a surf spot), 5 generic activity names (trails, a ski route
and a river path) and 1 duplicate identity (`scudders-falls`). Quarantined records are absent from every bundle, search
index and direct route.

### Activity curation queue

`scripts/curate-activity-candidates.mjs` searches Wikipedia for one destination
per source activity, runs the same live source gate as the audit, and writes
`artifacts/activity-curation-report.json`. Accepted candidates are review
material only; the curated JSON is never changed automatically. The weekly
workflow uploads the report and opens a review issue when candidates are
accepted. Nothing is published by this job.

### Guided caving evidence

Four of the 502 published cave systems carry source text for an established
guided visit. Each is classified `guided_caving`, keeps public access, and stays
the cave destination itself rather than a separate bookable tour product:

| Record | Source text | Decision |
|---|---|---|
| Minnetonka Cave | “A large limestone cave through which guided tours are offered. Lighting, walkways, and many stairs have been installed in the cave.” | `guided_caving`: guided tours are the cave's visitor offering. |
| Trezkinn Cave | “Entry permitted only with Queensland Parks and Wildlife Service ranger-guided tours.” | `guided_caving`: the only permitted visit is a ranger-guided tour. |
| Donna Cave (entrances “Donna Cave” and “Donna Cave Exit”) | “Entry permitted only with Queensland Parks and Wildlife Service ranger-guided tours.” / “Exit only with Queensland Parks and Wildlife Service ranger-guided tours.” | `guided_caving`: entry and exit are both restricted to ranger-guided tours. |
| Royal Arch Cave | “Entry permitted only with Queensland Parks and Wildlife Service ranger-guided tours.” | `guided_caving`: the only permitted visit is a ranger-guided tour. |

The counts are **39 show caves + 459 other public-access caves + 4 guided caving
records = 502 systems**; every system carries exactly one audit class. OSM
Taginfo returns **11 elements** for `sport=caving`; the catalogue does not treat
that tag as a licensed operator or a separate tour record, and **0 of the 29,089
published activity places** carry a caving or guided-caving activity.

### Empty disciplines

Two disciplines currently have no published places and render as honest zeroes
rather than invented records:

- **Snow & Ice:** splitboarding and winter mountaineering. OSM Taginfo reports
  **zero elements** for `sport=splitboarding`, `sport=winter_mountaineering`
  and `route=winter_hiking`; the only nearby tag, `route=winterwalks`, has
  **5** elements (checked 6 December 2026). No existing route record can be
  reclassified as splitboarding or winter mountaineering. A splitboard tour
  can only appear under the broader ski-touring tag, which does not identify
  it as splitboarding; the 13 mountaineering routes are selected by
  `sac_scale`, not by a winter tag.

The evidence is reproducible with `npm run verify:empty-disciplines`, which
queries the Taginfo stats API and the published cave and activity records on
disk. Its key output on 6 December 2026 was:

```json
{
  "tags": {
    "sport=splitboarding": 0,
    "sport=winter_mountaineering": 0,
    "route=winter_hiking": 0,
    "route=winterwalks": 5,
    "sport=caving": 11
  },
  "caveCatalogue": {
    "publishedSystems": 502,
    "guidedCavingSystems": 4,
    "guidedSystems": [
      { "name": "Minnetonka Cave", "auditClass": "guided-caving" },
      { "name": "Trezkinn Cave", "auditClass": "guided-caving" },
      { "name": "Donna Cave Exit", "auditClass": "guided-caving" },
      { "name": "Royal Arch Cave", "auditClass": "guided-caving" }
    ]
  },
  "activityCatalogue": {
    "publishedActivityPlaces": 29089,
    "checkedSourceRecords": 29101,
    "placesWithCavingActivity": 0
  },
  "guidedCaving": {
    "decision": "The four published systems whose source text names a guided visit are classified as guided_caving, each in exactly one primary caving discipline."
  },
  "zeros": {
    "splitboarding": "no source element; not reclassified",
    "winter-mountaineering": "no source element; not reclassified"
  }
}
```

The air, paddling, water, mountains, snow and cycling layers were filled on
6 December 2026; caving is served from the cave catalogue described above.
Bikepacking was reclassified from 23 already-published route
records whose own names say “bikepacking” (22 Montsec loops in Spain and the
South by Cycle route in Finland), keeping their mountain-biking or cycling
membership. Filling the remaining slots requires a new source and the same
admission gate; a zero is not a claim that the activity does not exist.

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
| Cave pages | 418 records | The exact Wikidata item or Wikipedia article the record names; no nearby or parent cave image |
| Verified climbing pages | 480 records | The exact Wikipedia title, Wikidata item within 2 km, not a settlement |
| Activity pages | 669 records | Wikimedia Commons image on a coordinate-bearing Wikidata item, non-settlement type, with a distinctive name token; direct OSM `image`/`wikimedia_commons` tags trusted |
| Places tabs | 9 slots / 8 distinct files | Editorial Commons photographs stored under `public/photos/`; Son Doong is used for both Caves and Caving |

That is **6,141 place-photo records** plus the tab editorial set. Place
photographs stay on Wikimedia thumbnail hosts and are not mirrored. No category
illustration is used on a detail page: a place without a sourced photograph
shows no image. Credit, author, licence and the Commons file page appear
wherever a photograph is shown. Images are place photography, not access, route,
condition or safety evidence. There is no user photo upload path.

The summit pass considered **6,328** candidates and returned **4,585** matches
before collapsing to 4,574 credited records; 213 came from the article
lead-image tier; 43 lead images were rejected because the file names a range, a
map or another subject; 164 name matches were rejected on coordinates; 1,163
items record no usable image. The activity pass considered **2,390** candidates
and rejected 500 on missing/nearby coordinates, 5 as settlements and 1,214 on
image or identity checks; 669 places carry an actual photograph.

`npm run check:photos` verifies every stored Commons file title through the
Commons image-info API, checks local `/photos/` assets on disk, and HEAD-checks a
small live sample (`--head-sample 12`). It is a link/asset integrity check, not
a visual or licensing review.

## Review queues (not published)

- **Mountain discovery:** a Wikidata query (CC0 1.0) returned 1,797 rows;
  1,491 qualified, 78 existing identities were excluded and **350** are in
  `data/mountain-candidates.json` as `awaiting_review`. No candidate has a
  public page. A named moderator must approve and then publish in two actions.
- **Activity curation:** `scripts/curate-activity-candidates.mjs` writes the
  weekly report described above. Accepted candidates are review material; the
  curated JSON is not changed automatically.
- **Community places:** a signed-in contributor submits a public https source, a
  note and an explicit CC0 1.0 dedication. The record is `pending` in D1 until a
  moderator approves it; rejection publishes nothing. No exact location is
  accepted for a sensitive site.

## Freshness and checked dates

| Dataset | Snapshot/check date | Freshness limit | What is checked |
|---|---|---|---|
| Climbing spots | 7 Dec 2026 | 45 days | OpenBeta fetch; admission audit |
| Climbing verification | 5 Dec 2026 | 45 days | Wikipedia/Wikidata identity scan |
| Caves | 4 Dec 2026 | 60 days | Cave World Map + show-cave access audit |
| Activity places | 6 Dec 2026 | 60 days | OSM/OpenSkiData source audit + live sample |
| Global summits | 3 Dec 2026 | Manual quarterly review | Wikidata prominence/coordinate qualification |
| Publisher summit rosters | Per edition | Manual per edition / quarterly | Publisher roster membership and facts |
| Photographs | 4–5 Dec 2026 | Weekly integrity check | Commons file titles + local assets + HEAD sample |

Every place source carries a checked date where one is known. The UI marks a
source **Current** within six months, **Re-check due** from six to twelve months
and **Stale** after a year. A source without a date is **Unchecked**; no date is
invented. `scripts/check-data-freshness.mjs` runs weekly and fails when the
climbing snapshot or climbing verification is more than 45 days old, or the cave
or activity snapshot is more than 60 days old. These limits match the deliberate
manual refresh cadence; they are not a daily-sync alarm.

## Collection and refresh schedule

| Job | Schedule (UTC) | Workflow | Writes |
|---|---|---|---|
| Climbing spots | Manual only | `refresh-data.yml` (`dataset=climbing`) | `data/climbing-spots/*`, audit report, meta |
| Climbing verification | Manual only | `refresh-data.yml` (`dataset=climbing-verification`) | `data/climbing-verification*.json` |
| Caves and show caves | Manual only | `refresh-data.yml` (`dataset=caves`) | `data/caves/*`, `data/cave-*.json`, meta |
| Activity places | Manual only | `refresh-data.yml` (`dataset=activities`) | `data/activity-osm-places.json`, `data/activity-photos.json`, `data/activity-meta.json`, the eight L2 `public/data/activity/<group>/<0-3>.json` chunk sets, the compact map shards and `src/data/activityPhotos/*` |
| Trail geometry | Manual only | `npm run sync:trails`; verified weekly in `data-quality.yml` | `public/data/activity/trails.json`, `data/activity-trails-meta.json`, `data/activity-trails-report.json` |
| Activity and mountain curation | Weekly Monday 05:23 | `curation.yml` | Verified gate/payload commit when changed, review artifacts and an issue |
| Data quality and freshness | Weekly Monday 06:17 | `data-quality.yml` | Issue and verification artifact only |
| CI | Push/PR to `main` | `ci.yml` | None |

Each manual refresh runs its audits, the catalogue-wide gate, the guidelines,
the full test suite and the build before committing. A failed fetch, validation
or push leaves the previous snapshot in place and opens or updates a GitHub
issue; a successful run closes it. The manual refresh is deliberately not
scheduled at high frequency: Overpass, Wikidata and OpenBeta have rate limits,
and a source refresh that commits to `main` needs human review of the diff.

The weekly jobs are:

- **`curation.yml`** — `npm run curate:weekly` (bounded collection, live
  doability verification, publish validation) plus `npm run discover:mountains`.
  It commits the verified client gate and gated activity payloads when they
  change, uploads the verified/failed counts, the publish report and review
  artifacts, and opens a review issue. It never approves a candidate. A
  transient source failure for a previously shipped record fails before the
  commit and leaves the previous gate in place.
- **`data-quality.yml`** — checks snapshot ages, re-runs the climbing admission
  audit, scans every activity source, applies `verify:pois --fail-on-regression`,
  runs `check:guidelines`, `check:photos` and the tests. It uploads evidence and
  opens a failure issue.
- **`ci.yml`** — the POI gate, guidelines, tests and build on pushes and pull
  requests.

There is no scheduled live source refresh today. The current weekly cadence is
quality detection and candidate curation; the live fetch remains a deliberate
manual action.

## Commands

```bash
# Activity layer
npm run audit:activities        # structure + re-fetch every primary source online
npm run verify:activities       # sceptical stratified OSM sample (default target 300)
node scripts/scan-activity-catalogue.mjs # source-wide name/duplicate/country scan
npm run check:guidelines        # admission rules, aliases, nearby review queue
npm run check:photos            # Commons titles, local assets, live HEAD sample
npm run sync:activity-pois      # rebuild generated places from OSM + OpenSkiData
npm run sync:activity-bundles   # rebuild the eight client bundles from existing JSON
npm run sync:activity-photos    # rebuild activity photo records
npm run sync:trails             # cached OSM geometry for trail places and the AT route
npm run verify:trails           # offline structure/provenance check for trails.json
npm run curate:activities       # harvest review candidates; publishes nothing

# Climbing
npm run sync:spots              # OpenBeta catalogue + admission audit
npm run sync:climbing-verification
npm run audit:climbing-spots    # re-run the admission audit without fetching
npm run sync:climbing-photos

# Caves and summits
npm run sync:caves
npm run sync:cave-access
npm run audit:caves
npm run sync:summits
npm run discover:mountains
npm run sync:cave-photos
npm run sync:photos

# Catalogue gate and checks
npm run verify:pois -- --fail-on-regression
npm run check:guidelines
npm run check:photos
node scripts/check-data-freshness.mjs

# App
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
| [Wikipedia](https://en.wikipedia.org/) | Several publisher rosters, route descriptions, summit/place articles, show-cave evidence | CC BY-SA 4.0 | Exact-title/API checks; source link per record |
| [Wikidata](https://query.wikidata.org/sparql) | Global summit index, show caves, climbing identity, Commons image ids | CC0 1.0 | SPARQL snapshots; per-record QID where present |
| [OpenBeta](https://api.openbeta.io/) | Climbing area names, hierarchy, coordinates, discipline totals, MP ids | CC0 1.0 | Paginated GraphQL; admission audit |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Cave entrances, activity features and routes, curated place elements | ODbL 1.0 | Overpass/API re-fetch; exact element URL per generated record |
| [Cave World Map](https://caveworldmap.com) | Static OSM cave entrance extract | ODbL 1.0 (OSM data) | Three GeoJSON files; identity/access audit |
| [OpenSkiMap / OpenSkiData](https://openskimap.org) | Candidate ski runs, re-fetched from OSM | ODbL 1.0 (OSM-derived) | CSV `runs.csv`; OSM element re-fetch per accepted run |
| [Natural Earth](https://www.naturalearthdata.com/) | Country and admin-1 labels for generated activity records | Public domain | Static GeoJSON; labels only |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Place photographs and credits | 40 free licences, mostly CC BY-SA 3.0/4.0 and public domain | Exact item/article/title checks; weekly integrity audit |
| [USFS Bighorn climbing inventory](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0) | Tensleep project boundary and twelve selected routes | Public-domain US government data | Manual editorial selection; `globalid` per route |
| [Mountain Project](https://www.mountainproject.com/about) | Outbound area links; API is credential-gated and no key is held | Linked, not imported | Direct numeric area ids; no scraping; access probe above |
| [Hiking Project](https://www.hikingproject.com/), [MTB Project](https://www.mtbproject.com/), [Trail Run Project](https://www.trailrunproject.com/), [Powder Project](https://www.powderproject.com/) | Outbound trail-search planning links; API is credential-gated and no key is held | Linked, not imported; onX terms prohibit crawlers/downloads | `search?q=` link; no scraping; access probe above |

## What is deliberately absent

- No Mountain Project, Hiking/MTB/Trail Run/Powder Project, guidebook, operator
  or tour content, and no scraping of sites whose terms prohibit it. A key
  supplied to the committed collector would add only source-only API records
  until the separate exact-doability check labels them verified.
- No AllTrails, Komoot, Strava or social route data.
- No booking, price or availability inventory.
- No live conditions, weather, tides, flow, avalanche or water-quality feed.
- No legal-access determination or permission claim.
- No invented elevations, prominence, coordinates, grades or route lines.
- No user photo uploads, public profiles, ratings or comments.
- No complete-inventory claim for climbing, caves or activity places.
- No unpublished candidate is exposed through search, a bundle or a direct
  route.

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
| `data/caves/*.json` | 32 cave-entrance shards; meta in `src/data/cavesMeta.ts` |
| `data/cave-access.json` | Wikidata show-cave snapshot |
| `data/cave-audit-report.json` | Identity, access and grouping audit |
| `data/activity-places.json` | 1,132 hand-reviewed activity places |
| `data/activity-osm-places.json` | 27,969 generated source places (OSM; ski runs cross-checked through OpenSkiData against OSM) |
| `data/activity-meta.json` | Counts, eight-category membership and curated slugs |
| `public/data/activity/*` | Eight categories split into four L2 chunks each, compact map shards, slug index, search index and trail geometry |
| `data/place-photos.json`, `data/cave-photos.json`, `data/climbing-photos.json`, `data/activity-photos.json` | Photo credits and licence records |
| `src/data/tabPhotos.ts` | Editorial Places-tab photographs |
| `data/mountain-candidates.json` | Private mountain review queue |
| `data/mountain-discovery-report.json` | Candidate qualification/rejection report |
| `data/poi-verification-report.json` | Catalogue-wide gate totals, reasons, samples, regressions |
| `src/data/tensleep.ts` | Twelve-route editorial selection and its place record |

## Reliability questions to settle

These are the decisions that should drive the next data pass. They are listed
here rather than spread across old plan documents.

1. **Climbing volume vs confidence.** 51,534 areas are published: 47,330 have
   recorded evidence (including 626 independently verified), 180 are hierarchy
   containers and 4,024 are source-only. Is a large directory layer acceptable
   when every row is labelled, or should the public layer be narrowed to
   recorded/verified evidence? The current default is to publish the directory
   and reserve “verified” for the smaller identity tier.
2. **OpenBeta hierarchy and links.** 972 roots, 38,573 direct Mountain Project
   ids, 221 whole-degree coordinates and 3 missing points remain. Which
   hierarchy/link defects should block publication rather than merely label a
   row?
3. **Generated activity identity.** 27,957 generated places come from OSM tags;
   1,132 are hand-reviewed. How much field checking is realistic, and should
   weekly curation grow the curated share or only replace broken generated rows?
4. **Caves are mostly suppressed.** 70,767 cave systems have no public-access
   evidence. Is a 502-system public layer the right size, or should access
   evidence be expanded from another licensed source?
5. **Ski refresh.** The ski layer includes 4,000 selected OpenSkiData runs,
   refreshed on 6 December 2026. Should it be refreshed on a schedule, and how
   should a changed run identity be handled without duplicating a resort?
6. **Source drift.** The full audit re-fetches every primary source. How often
   should that run, and which upstream failures should quarantine a record
   instead of merely opening an issue?
7. **Photographs.** 6,141 place pages have a sourced image and the rest show
   none. Is the current exact-identity bar the right trade-off, or is more
   coverage worth accepting a weaker match?
8. **Review ownership.** Weekly curation produces candidates, but no reviewer is
   named in the repository. Who accepts, rejects and records the reason?
9. **Experiences.** Curated itineraries should consume published records only.
   Which three pilot experiences prove the model before any experience index is
   built?
10. **Licensing.** The legal/licensing review is still open. Which guidebook or
    land-manager route sources are approved for a route-level pilot?
11. **Remaining empty disciplines.** Two disciplines still have no published
    places: splitboarding and winter mountaineering. Both have no OSM tag
    elements to select. Which licensed sources fill them, and which should stay
    empty rather than be padded?

# Terrane data provenance

Every published record in Terrane comes from a named public source. This file is
the index of what is in the catalogue, where each field comes from, which licence
applies, how the record is verified, and how it is refreshed. It covers the
published app, not the private review queues.

Last verified: **5 December 2026**. Counts below are the audited published
counts, not estimates.

## Ground rules

- A record enters the catalogue only when its identity, point and source are
  present. Unknown fields stay unknown; no elevation, prominence, coordinate,
  activity or access claim is invented to complete a record.
- A source is stored per record and linked in the UI. Aggregate counts are
  labelled as counts, not as complete inventories.
- Identity evidence is not access evidence. A verified place is the thing its
  name says; it is not a promise that it is open, legal, safe or currently
  usable.
- Facilities, rental desks, tour products, lodges, parking areas and operator
  pages are not places. Names that indicate them are rejected.
- Generated data is written by the scripts in `scripts/`, never hand-edited.
  Hand-reviewed records live in explicit JSON files and keep their own sources.
- Mountain Project is linked to, never scraped. No guidebook, operator or
  route-description content is copied.

## Verification rule

A record is published only when its identity, location, source and activity
claim are supported. The deterministic gate is `npm run verify:pois`; it reads
the committed snapshots, regenerates the activity bundles from accepted records
and writes a per-record verdict plus a report. Anything that fails is
quarantined, not deleted, and the client only loads the published set.

- **Climbing:** independently verified means an exact English Wikipedia title,
  a Wikidata point within 2 km, a non-settlement item and a climbing-area or
  climbable-landform category. Recorded means an OpenBeta climb total under the
  area or a descendant. Source-only means a numeric Mountain Project directory
  id with no recorded climb. Known closures, private/no-access, facilities,
  synthetic rows with no activity and unusable rows are quarantined.
- **Caves:** a specific non-generic name, a stable OSM or Wikidata/Wikipedia
  identity, and positive public-access evidence (Wikidata show-cave class or
  explicit visitor text). A mapped entrance, opening hours or a nearby show cave
  is not access evidence. Sensitive, closed and uncertain groupings stay
  suppressed.
- **Activities:** a specific named destination, a usable non-zero coordinate, a
  named source or activity-encoding OSM tag, and no facility or generic-name
  match. A generated record is never treated as a field check; the page states
  that access and conditions must be checked.
- **Summits and ranges:** a specific name, a named publisher-list or Wikidata
  source, and a usable coordinate or an explicitly unknown one. A range is a
  derived label shared by at least two sourced, mapped summits, not a separate
  boundary.

OpenStreetMap elements are audit evidence and are never rendered as outbound
destination links. Activity pages link a specialist, official or encyclopaedic
source; climbing pages may link a direct Mountain Project area id or Wikipedia;
cave pages link their source and access evidence. No Mountain Project,
guidebook or operator content is copied.

## At a glance

| Dataset | Published | Primary source | Licence | Refresh | Verification |
|---|---:|---|---|---|---|
| Publisher peak lists | 1,475 objectives in 23 lists | AMC, SMC, 14ers.com, clubs, DoBIH, Wikipedia lists | Varies; DoBIH CC BY 4.0, Wikipedia CC BY-SA 4.0 | Manual per edition, quarterly review | Membership and facts checked against the publisher; source link on every peak |
| Global summit index | 4,853 summits | Wikidata | CC0 1.0 | Manual snapshot; re-check quarterly | Prominence ≥ 300 m, coordinate, elevation and country qualification; identity dedupe |
| Summit catalogue | 6,328 objectives | Publisher lists + Wikidata | As above | Manual | 6,314 mapped; every record has a source |
| Climbing areas | 51,573 records | OpenBeta GraphQL API | CC0 1.0 | Manual monthly/quarterly review | Admission audit + Wikipedia/Wikidata identity tier |
| Caves | 502 records / 554 entrances | OpenStreetMap via Cave World Map + Wikidata show caves | ODbL 1.0 / CC0 1.0 | Manual monthly/quarterly review | Deterministic identity audit + public-access evidence |
| Activity places | 23,470 places | Curated Wikipedia/OSM/official pages + OpenStreetMap + OpenSkiData | CC BY-SA 4.0 / ODbL 1.0 | Manual; ski slice one-off | Full online source re-fetch, structure audit, sampler |
| Tensleep routes | 12 routes | USFS Bighorn climbing inventory | Public-domain US government data | Manual | One route per wall; names/grades as recorded; source per route |
| Place photographs | 6,141 credited images | Wikimedia Commons | Free licences | Manual snapshot | Exact item/article or titled lead image, coordinate-checked |
| Mountain discovery queue | 0 published (350 candidates) | Wikidata | CC0 1.0 | Weekly curation; manual publication | Private review queue; two-step moderator approval |
| Community places | User-submitted | Contributor public URL | CC0 1.0 | On moderation | Pending until a moderator approves |

## Peak lists and summit facts

The catalogue has **23 complete peak lists** with **1,764 memberships** over
**1,475 unique objectives**. A peak can belong to several lists and keeps one
record. Ranks are the publisher's order; Terrane does not grant finisher status.

| List | Members | Membership / rules source | Facts source |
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
| New England Hundred Highest | 100 | AMC | Wikipedia list, citing AMC; USGS GNIS coordinates |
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

Cross-list duplicates collapse onto one record. The 50 state highpoints include
named high points that are not summits (Ebright Azimuth, Britton Hill and
others); they remain the official state highpoint and keep the published name.
The Colorado list is the 58 named fourteeners, not a single prominence rule: 53
clear 300 feet and the Colorado Mountain Club recognises 54 for completion.
Catskill Graham and Doubletop are closed and absent; the current 33-peak roster
is published. The UIAA list deliberately includes sub-summits; a sub-summit
whose only published coordinate belongs to its parent massif stays unmapped
rather than being stacked on the parent point. Both continent definitions are
published side by side so the choice is visible.

### Global summit index

| Field | Source |
|---|---|
| Mountain identity, coordinate, elevation, prominence, country, range | [Wikidata](https://www.wikidata.org/), CC0 1.0 |
| Supporting article link and easiest-route description | English Wikipedia, CC BY-SA 4.0 |
| Photograph | Wikimedia Commons; see below |

**4,853 records** across **146 countries**, snapshot checked **3 December 2026**.
Qualification requires a recorded prominence of at least 300 m, a valid
coordinate, an elevation and a country, and excludes existing catalogue
identities by slug, name distance and proximity. **6,314** of the combined
6,328 summit objectives are mapped. **1,228** records keep a Wikipedia
easiest-route description; **965** are classified from it: **370 hike**, **228
scramble**, **367 mountaineering**. A blank or ambiguous description stays
unknown. The index is reach, not a survey: Wikidata prominence and elevation can
be community-sourced or stale.

## Climbing areas

| Field | Source |
|---|---|
| Name, parent/child hierarchy, coordinate, source key | [OpenBeta](https://openbeta.io) public GraphQL API |
| Discipline totals (trad, sport, boulder, ice, mixed, alpine, aid, top rope, snow, deep-water solo) | OpenBeta climb aggregates under the area and its descendants |
| Mountain Project area id | OpenBeta's open dataset; outbound link only |
| Identity verification | English Wikipedia title + Wikidata item within 2 km, not a settlement, categorised as a climbing area or climbable landform |
| Photograph | Wikimedia Commons, exact Wikipedia title, coordinate within 2 km |

**52,627 source records** checked 5 December 2026 (10,026 areas, 41,199 crags
and 1,402 boulder-area rows); the admission audit publishes **51,573**, with
973 published roots. The tiering:

- **628 independently verified** (71 climbing-area categories, 557 landform
  categories) by an exact English Wikipedia title whose Wikidata item is within
  2 km and whose type is not a settlement.
- **47,363 with a recorded climb** somewhere under the area or a descendant;
  **182** contain activity only in a sub-area.
- **4,028 source-only**: a numeric Mountain Project directory id or an active
  hierarchy container with no climb total on the row itself. They stay published
  because a missing aggregate is a data gap, not evidence that the crag does not
  exist.
- **1,054 quarantined**: 884 synthetic OpenBeta source rows with no directory
  identity or activity evidence, 119 known closure/private/no-access, 23
  facility or tour products, 21 editorial test rows and 7 records literally
  named `Unknown`. They remain in the shards with audit code 0 and have no
  public page.

**38,608** records have a direct Mountain Project area id and link to
`mountainproject.com/area/<id>`; the rest link to a name search rather than a
guessed URL. Mountain Project's published 83,635 areas mean the direct ids cover
46% of its area count, not all of it. The catalogue covers 31 countries, with
heavy US coverage and thin international coverage.

Coordinates are classified, not trusted blindly: **51,348 mapped**, **222
whole-degree source defaults**, **3 missing points**. The 225 unusable points
keep their pages and hierarchy but are not placed on the globe or used for
distance. **99** records have no region and
**4,217** no recorded style; both stay blank rather than guessed. The layer is
location-only: no route, grade, description or beta is imported. Mountain
Project's terms prohibit crawling, so no MP page content is copied.

## Caves

| Field | Source |
|---|---|
| Entrance identity, name, coordinate, OSM element id, country | [OpenStreetMap](https://www.openstreetmap.org/copyright) `natural=cave_entrance`, via [Cave World Map](https://caveworldmap.com)'s monthly extract |
| Website, Wikipedia, Wikidata, operator, opening hours, phone, address, wheelchair, capacity | OSM tags where present |
| Public-access evidence and 59 missing show caves | Wikidata show-cave class Q2232001, CC0 1.0 |
| Photograph | Wikimedia Commons via the exact Wikidata item or Wikipedia article |

The raw catalogue is **72,951 rows**: **72,892 OSM entrances** plus **59
Wikidata show caves** the extract lacked, grouped into **71,278 source records**.
Entrances join one cave when they share a Wikipedia article or Wikidata item, or
an accent-free name within 2 km in the same country; generic names never group
by name alone. The identity audit and the access audit publish **502 records**
and **554 entrances** across **57 countries**.

Access is never inferred from opening hours, a website, a wheelchair tag or a
nearby entrance. A record needs the Wikidata show-cave class or explicit visitor
text (show cave, guided tours, open to the public, entrance fee, visitor centre,
illuminated cave, installed walkways). An explicit closure or restriction
overrides it. **503 records (556 entrances)** are access-open, **70,767** have no
access evidence and **8** are explicitly closed. **435** show caves link to an
OSM entrance, **59** are added and **38** stay unresolved at 100 m–2 km rather
than merged on a guess; 8 park, reserve, cemetery or memorial items are
excluded. One open record is suppressed because its name is not a cave.

The catalogue is an index, not a survey: no length, depth, difficulty, route or
interior description, and no opening check. A show cave can close for bats,
weather, maintenance or land-management reasons.

## Activity places

Two layers are merged into one place-first catalogue with a page at
`/activities/:slug` and five category bundles.

### Hand-reviewed records: 1,132

| Field | Source |
|---|---|
| Identity, coordinate, country, region, summary, `editorial` flag, access caveat | Editor, from the primary source and the linked record |
| Primary evidence | 860 English Wikipedia references (857 unique articles), 270 named OpenStreetMap elements and 2 official public pages |
| Licence | Wikipedia CC BY-SA 4.0; OpenStreetMap ODbL 1.0; official pages under their own terms, linked only |

Each record's identity, coordinate and activity claim was reviewed against the
cited page. That does not make every description editorial: **47 records carry
`editorial: true`** and a human-written summary. The other 1,085 hand-reviewed
records still use a template-generated orientation sentence, so their pages
label it as a source note. Wikipedia text is not copied.

### Generated records: 22,338

| Activity | Group | Evidence | Members |
|---|---|---|---:|
| Kayaking | Water sports | `route=canoe` relations | 555 |
| Whitewater | Water sports | `whitewater` tag or `waterway=rapids` | 3,563 |
| Tubing | Water sports | `sport=tubing` | 4 |
| Surfing | Water sports | `sport=surfing` | 244 |
| Scuba diving | Water sports | `sport=scuba_diving` | 1,198 |
| Hiking | Trails | `route=foot` or `route=hiking`, national/international network | 227 |
| Backpacking | Trails | the same foot routes, for overnight travel | 227 |
| Alpine skiing | Snow sports | `piste:type=downhill`, verified against OpenSkiData | 1,483 |
| Snowboarding | Snow sports | `piste:type=snow_park`, verified against OpenSkiData | 490 |
| Ski touring | Snow sports | `piste:type=skitour`, verified against OpenSkiData | 796 |
| Cross-country skiing | Snow sports | `piste:type=nordic`, verified against OpenSkiData | 1,200 |
| Snowshoeing | Snow sports | `route=snowshoe` | 5 |
| Sledding | Snow sports | `piste:type=sled` | 1,092 |
| Horse riding | Trails | `route=horse` relations | 4,662 |
| Mountain biking | Wheels | `route=mtb` | 2,152 |
| Cycling | Wheels | `route=bicycle`, national/international network | 3,381 |
| Via ferrata | Via ferrata | `highway=via_ferrata` | 1,854 |

The table's last column counts generated memberships, not unique records: the
227 foot routes carry both hiking and backpacking, so the column sums above
23,133.

**23,470 places** in **130 countries**: **1,132 curated + 22,338 generated**.
The **24,293 published activity memberships** exceed the place count because a
trail can be hiking and backpacking, or a river can be kayaking and whitewater.
Category counts: **Water sports 5,900**, **Trails 5,221**, **Snow sports 4,573**,
**Wheels 5,784**, **Via ferrata 1,996**. Where Natural Earth has no admin-1
polygon at a generated point, the region is labelled **Countrywide** rather than
a route placeholder.

Country and region labels use [Natural Earth](https://www.naturalearthdata.com/)
1:50m country and 1:10m admin-1 boundaries (public domain). Natural Earth is a
label source, not activity evidence. Each generated record keeps the exact OSM
element URL as its source and the OSM element type/id in `osm`. The 3,969 ski
memberships also keep their OpenSkiMap object page as a reference and
specialist link; the OSM piste remains the primary audit source.

The generator rejects:

- facility tags (`amenity`, `building`, `shop`, `office`, `craft`, `harbour`,
  `marina`), facility leisure values, water towers and slipways;
- accommodation and activity-business names (lodge, hotel, hostel, resort,
  campground, chalet, guest centre, surf/dive/kite/paddle school or shop,
  riding school or stable, club, tours, guide service and their common German,
  French and Dutch equivalents), using shared rules in
  `scripts/lib/activity-name-rules.mjs`;
- proposed, construction, abandoned, disused, razed, demolished and removed
  features;
- access points, numeric-only names, route-code-only names, Wikidata ids
  (`Q…`), generic names and editorial placeholders;
- duplicate names at the same location, and the same normalized name within
  2 km (the duplicate sections of one feature or route); same-named runs in
  different ski areas are distinct;
- indoor ski halls, sports centres, buildings and stations that carry a piste
  tag on the facility rather than on an outdoor run;
- points with no country polygon match or a 0,0 coordinate.

Scuba diving is filtered more strictly: `tourism` and `leisure` elements are
excluded, so underwater artworks, dive shops, dive centres and pool training
sites do not enter. The final scuba-diving set is **1,198** named dive sites.
Horse riding likewise excludes riding schools and stables; the final set is
**4,662** named `route=horse` routes. Both are first-class filters in the
running app, with their own counts, list results, detail pages and category map
layer.

### Catalogue-wide verification

`node scripts/scan-activity-catalogue.mjs` scans every activity source record
for facility/business names, malformed names, duplicate slugs and source URLs,
same-name same-activity near-duplicates within 2 km, and country-polygon
mismatches. Final published state: **0 facility/business names, 0 malformed
names, 0 duplicates and 0 same-activity near-duplicates** across 23,496 source
records (23,470 published; 26 quarantined). The scan reports 41
border-country labels and 60 off-shore points separately; neither is a duplicate
identity.

The scan reports **60 off-shore or no-polygon points** and **41 border-country
labels** separately. These are
surf breaks, small islands, coastal features and river/lake points just outside
Natural Earth's 1:50m land polygons. For every one, the nearest country matches
the assigned country (maximum nearest distance 59.5 km), so they are documented
coastal exceptions rather than unresolved mismatches.

The independent live sample (`npm run verify:activities -- --target 300`)
follows stored OSM element links and re-fetches the current tags. Final result:
**300 sampled, 300 passed, 0 issues**, across all 17 activities and all six
continents with records (Africa, Asia, Europe, North America, Oceania and South
America). The full audit separately re-fetches every primary source:
**23,496 source records valid, 0 flagged**, with 857 Wikipedia pages, 22,634 OSM
elements and 2 official pages resolved.

Nine hand-reviewed records were removed in this pass: two nature centres whose
names were facilities, six duplicate route records (`eurovelo-15-rhine-cycle-route`,
`eurovelo-6-the-rivers-route`, `szczecin-lagoon-cycling-path`,
`northwestern-path`, `vistula-river-cycling-route`, `west-coast-route`) and one
cross-activity duplicate (`lake-louise-canada`, merged into `lake-louise`).
Thirty-two records had country, region or summary corrections for border
features and long-distance routes, and the Wikidata-id record `q4902980` became
**Bibbulmun Track**. The exact list is preserved in the activity audit records; the current rules and
counts are in this document.

### What the activity layer is not

- Not a complete world inventory of trails, rivers, breaks, dive sites or
  riding routes. OSM coverage is uneven and absence is not evidence.
- Not a route guide: no route line, turn-by-turn instruction, grade,
  difficulty, distance, elevation profile or GPX.
- Not a live condition, tide, flow, snow, avalanche, water-quality, permit,
  price, booking or legal-access check.
- Not a facility directory: no rental desks, schools, guides, tours or lodging.
- Coordinates locate the destination; they are not surveyed trailheads, put-ins
  or moorings.

## Tensleep route list

Twelve routes across twelve normalized walls, selected from the U.S. Forest
Service Bighorn climbing inventory and placed on the verified USFS Tensleep
Project Area boundary
([FeatureServer](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0)).
The selection is editorial: one route per wall, sport or trad only, no recorded
raptor or sensitive-plant note, and names and grades exactly as recorded. Each
route cites the inventory query by `globalid`. It is a curated selection, not a
complete Tensleep inventory, and Mountain Project is not a source.

## Photographs

| Surface | Images | Rule |
|---|---:|---|
| Summit pages | 4,574 | Wikidata `P18`, or the English Wikipedia lead image accepted only when Commons carries the file and its title/description names the summit; a named-article match needs a coordinate within 25 km and elevation within 400 m |
| Cave pages | 418 | The exact Wikidata item or Wikipedia article the record names; no nearby or parent cave image |
| Verified climbing pages | 480 | The exact Wikipedia title, Wikidata item within 2 km, not a settlement |
| Activity pages | 669 | Wikimedia Commons image on a coordinate-bearing Wikidata item, non-settlement type, with a distinctive name token; direct OSM `image`/`wikimedia_commons` tags trusted |
| Category tabs | 8 | Editorial Commons photographs: Matterhorn (Liridon, CC BY-SA 4.0), Son Doong (Dave Bunnell, CC BY-SA 4.0), Yosemite climbing (tpuyol, CC BY 2.0) and five activity-tab photographs |

Place photographs stay on Wikimedia thumbnail hosts and are not mirrored. The
eight tab photographs are stored under `public/photos/`. No category
illustration is used on a detail page: a place without a sourced photograph
shows no image. Credit, author, licence and the Commons file page appear
wherever a photograph is shown. Images are place photography, not access, route,
condition or safety evidence.
There is no user photo upload path. 213 summit photographs came from the article
lead-image tier; 43 lead images were rejected because the file names a range, a
map or another subject; 164 name matches were rejected on coordinates; 1,163
items record no usable image. The activity pass considered 2,390 candidates and
rejected 500 on missing/nearby coordinates, 5 as settlements and 1,214 on image
or identity checks; 669 places carry an actual photograph and the rest show no
photograph.

## Review queues (not published)

- **Mountain discovery**: a Wikidata query (CC0 1.0) returned 1,797 rows;
  1,491 qualified, 78 existing identities were excluded and 350 are in
  `data/mountain-candidates.json` as `awaiting_review`. No candidate has a
  public page. A named moderator must approve and then publish in two actions.
- **Activity curation**: `scripts/curate-activity-candidates.mjs` searches
  Wikipedia for one destination per activity, runs the same live source gate as
  the audit and writes `artifacts/activity-curation-report.json`. Accepted
  candidates are review material; the curated JSON is not changed
  automatically. The weekly workflow uploads the report.
- **Community places**: a signed-in contributor submits a public https source, a
  note and an explicit CC0 1.0 dedication. The record is `pending` in D1 until a
  moderator approves it; rejection publishes nothing. No exact location is
  accepted for a sensitive site.

## Freshness

Every place source carries a checked date where one is known. The UI marks a
source **Current** within six months, **Re-check due** from six to twelve months
and **Stale** after a year. A source without a date is **Unchecked**; no date is
invented. `scripts/check-data-freshness.mjs` runs weekly and fails when the
climbing snapshot is more than 45 days old, the climbing verification tier is
more than 45 days old, or the cave or activity snapshots are more than 60 days
old. These limits match the deliberate manual refresh cadence; they are not a
daily-sync alarm.

## Refresh schedule

| Job | Schedule (UTC) | Workflow | Writes |
|---|---|---|---|
| Climbing spots | Manual only | `refresh-data.yml` (`dataset=climbing`) | `data/climbing-spots/*`, audit report, meta |
| Climbing verification | Manual only | `refresh-data.yml` (`dataset=climbing-verification`) | `data/climbing-verification*.json` |
| Caves and show caves | Manual only | `refresh-data.yml` (`dataset=caves`) | `data/caves/*`, `data/cave-*.json`, meta |
| Activity places | Manual only | `refresh-data.yml` (`dataset=activities`) | `data/activity-osm-places.json`, `data/activity-photos.json`, `data/activity-meta.json`, `public/data/activity/*`, `src/data/activityPhotos/*` |
| Activity and mountain curation | Weekly Monday 05:23 | `curation.yml` | Report and private queue artifacts only |
| Data quality and freshness | Weekly Monday 06:17 | `data-quality.yml` | Issue and verification artifact only |
| CI | Push/PR to `main` | `ci.yml` | None |

Each manual refresh runs its audits, the catalogue-wide gate, the full test suite
and the build before committing. A failed fetch, validation or push leaves the
previous snapshot in place and opens or updates a GitHub issue; a successful run
closes it. Publisher lists are edition-based and are reviewed manually at each
edition and at least quarterly. The workflow map and runbooks are in
[OPERATIONS.md](OPERATIONS.md).

## Commands

```bash
# Activity layer
npm run audit:activities        # structure + re-fetch every primary source online
npm run verify:activities       # sceptical OSM sample across every activity
npm run check:guidelines        # admission rules, aliases, nearby review queue
npm run check:photos            # every credited page photograph resolves through Commons
npm run sync:activity-pois      # rebuild from OpenStreetMap + Natural Earth
npm run sync:activity-bundles   # rebuild client bundles from existing JSON
npm run curate:activities       # harvest review candidates; publishes nothing

# Climbing
npm run sync:spots              # OpenBeta catalogue
npm run audit:climbing-spots    # admission + verification counts
npm run sync:climbing-verification

# Caves and summits
npm run sync:caves
npm run sync:cave-access
npm run audit:caves
npm run sync:summits

# Everything
npm test
npm run build
```

## Source registry

| Source | Used for | Licence |
|---|---|---|
| [Appalachian Mountain Club](https://www.amc4000footer.org/) | NH 48, New England 67, New England Hundred Highest, Northeast 115 membership and rules | Publisher terms; facts attributed |
| [NH48.info](https://nh48.info/catalog) | NH 48 names, elevations, prominence, coordinates | Publisher terms; USGS/OSM facts |
| [14ers.com](https://www.14ers.com/14ers) and [5280/NGS](https://5280.com/the-revised-list-of-colorados-14000-foot-peaks-by-elevation) | Colorado 14ers membership, names, coordinates, 2024 elevations | Publisher terms; NGS public data |
| [Scottish Mountaineering Club](https://www.smc.org.uk/hills) | Munros, Corbetts, Donalds, Furths, Grahams membership and rules | Publisher terms |
| [DoBIH](https://www.hill-bagging.co.uk/dobih/) v18/v18.5 | Heights, drops, coordinates, regions for British and Irish hills | CC BY 4.0 |
| [Wainwright guides](https://www.wainwright.org.uk/) | 214 Wainwright fells membership | Publisher terms |
| [Adirondack 46ers](https://adk46er.org/peaks/) | ADK 46 membership | Publisher terms |
| [Catskill 3500 Club](https://www.catskill3500club.org/peaks) and [Catskill Hiker](https://www.catskillhiker.net/Catskill35/peak_list.shtml) | 33 current Catskill peaks, heights, coordinates | Publisher terms |
| [Georgia Appalachian Trail Club](https://georgia-atclub.org/for-hikers/georgia-4000/) | Georgia 4,000 membership and elevations | Publisher terms |
| [Highpointers Club](https://highpointers.org/us-highpoint-guide) | 50 state highpoints membership | Publisher terms |
| [UIAA](https://www.theuiaa.org/4000-alps/) | Alpine 4000ers and eight-thousanders recognition | Publisher terms |
| [Wikipedia](https://en.wikipedia.org/) | Several list rosters, route descriptions, summit and place articles | CC BY-SA 4.0 |
| [Wikidata](https://www.wikidata.org/) | Global summit index, show caves, identity links, Commons image ids | CC0 1.0 |
| [OpenBeta](https://openbeta.io) | Climbing area names, hierarchy, coordinates, discipline totals, MP ids | CC0 1.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Cave entrances, activity features and routes, curated place elements | ODbL 1.0 |
| [Cave World Map](https://caveworldmap.com) | Monthly OSM cave entrance extract | ODbL 1.0 (OSM data) |
| [Natural Earth](https://www.naturalearthdata.com/) | Country and admin-1 labels for generated activity records | Public domain |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Place photographs and credits | 40 free licences, mostly CC BY-SA 3.0/4.0 and public domain |
| [USFS Bighorn climbing inventory](https://services1.arcgis.com/gGHDlz6USftL5Pau/arcgis/rest/services/Tensleep_Project_Area/FeatureServer/0) | Tensleep project boundary and twelve selected routes | Public-domain US government data |
| [Mountain Project](https://www.mountainproject.com/about) | Outbound area links only; no content copied | Linked, not imported |

## What is deliberately absent

- No Mountain Project, guidebook, operator or tour content, and no scraping of
  sites whose terms prohibit it.
- No AllTrails, Komoot, Strava or social route data.
- No booking, price or availability inventory.
- No live conditions, weather, tides, flow, avalanche or water-quality feed.
- No legal-access determination or permission claim.
- No invented elevations, prominence, coordinates, grades or route lines.
- No user photo uploads, public profiles, ratings or comments.
- No complete-inventory claim for climbing, caves or activity places.

## File map

| File | Contents |
|---|---|
| `src/data/catalogue.ts` | Publisher list records and peak facts |
| `data/world-summits.json` | Global summit index; report in `data/world-summits-report.json` |
| `data/climbing-spots/*.json` | Climbing area shards; meta in `src/data/climbingSpotsMeta.ts` |
| `data/climbing-verification.json` | Wikipedia/Wikidata verification tier; report alongside |
| `data/caves/*.json` | Cave entrance shards; meta in `src/data/cavesMeta.ts` |
| `data/cave-access.json` | Wikidata show-cave snapshot |
| `data/cave-audit-report.json` | Identity and access audit output |
| `data/activity-places.json` | 1,132 hand-reviewed activity places |
| `data/activity-osm-places.json` | 22,338 generated activity places (OpenStreetMap; ski runs verified through OpenStreetMap against OpenSkiData) |
| `data/activity-meta.json` | Counts and curated slugs used by the client |
| `public/data/activity/*.json` | Lazy category bundles and slug index |
| `data/place-photos.json`, `data/cave-photos.json`, `data/climbing-photos.json`, `data/activity-photos.json` | Photo credits and licence records |
| `data/mountain-candidates.json` | Private mountain review queue |
| `src/data/tensleep.ts` | Twelve-route editorial list |

## Reliability questions to settle

These are the decisions that should drive the next data pass. They are listed
here rather than spread across old plan documents.

1. **Climbing volume vs confidence.** 51,573 locations are published, but only
   628 are independently verified. Is a large source-only layer acceptable when
   every row is labelled, or should the public layer be narrowed to stronger
   evidence? The current default is to publish the source index and reserve
   “verified” for the smaller tier.
2. **OpenBeta hierarchy and links.** 973 roots, 38,608 direct Mountain Project
   ids, 222 whole-degree coordinates and 3 zero placeholders remain. Which
   hierarchy/link defects should block publication rather than merely label a
   row?
3. **Generated activity identity.** 22,338 records come from OSM tags; 1,132 are
   hand-reviewed. How much field checking is realistic, and should weekly
   curation grow the curated share or only replace broken generated rows?
4. **Caves are mostly suppressed.** 70,776 cave systems have no public-access
   evidence. Is a 502-record public layer the right size, or should access
   evidence be expanded from another licensed source?
5. **Ski refresh.** The four ski categories came from a one-off OpenSkiData
   slice. Should they be refreshed on a schedule, and how should a changed run
   identity be handled without duplicating a resort?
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

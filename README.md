# Terrane

A quiet record of climbing and outdoor places: a blue-hour globe, 51,580
published climbing areas linked to Mountain Project where the open index has an
id, 554 public-access cave entrances in 502 cave records, 18,976 source-verified
activity places across 12 activities, twenty-three complete peak lists, one sourced
editorial route list, a private climbing journal, a passport of marks and a
portable archive. The globe is the way in; the record is still the through-line.

## Sections

- **Explore** — the interactive globe, Discover search and the combined catalogue. Summits, climbing areas and caves each have their own layer toggle, so the globe can be read one subject at a time. Clicking a summit, climbing area or cave flies the camera to it and opens a preview with a link to its page; the summit label still opens the summit page directly. A browser location control drops a "You" marker with its accuracy circle on the globe and shows straight-line distances on climbing area, cave and summit pages, catalogue rows, Discover results and summit tables. Once a location fix exists, Discover's Near me toggle lists the closest climbing areas and summits and sorts search results by distance; it is session-only and never uploaded. A save control on climbing area, cave, place and summit pages adds the location to a private list, creating "Want to go" on the first save.
- **Places** — one index with seven place categories. **Climbing areas** holds 51,580 published locations from 52,627 OpenBeta source records, 38,608 of them directly linked to their Mountain Project area. 628 are independently verified against an exact English Wikipedia article and its Wikidata item, 47,366 have a recorded climb under the area or a descendant, and 4,032 are source-only because OpenBeta records no climb total; 1,047 source records are quarantined (884 synthetic source rows with no directory or activity evidence, 119 known closure/private/no-access, 23 facility/tour products and 21 editorial test/placeholder rows) and stay in the shards with no public page; `npm run audit:climbing-spots` is the repeatable check; a verified row says so, and the evidence filter offers Verified, Recorded climbs or Source only (`?evidence=verified` is a shareable, reload-safe link); a container with activity only in a sub-area says so on its page. 47,363 carry OpenBeta's discipline totals so a row says Trad, Sport, Boulder, Ice, Mixed, Alpine, Aid or Top rope instead of a generic climbing label; the areas are also zoom-tiered clustered layers on the globe and searchable in Discover; browsing starts at the 973 published roots, the result line states how many are shown of the filtered set and the tab states the full index count, a style filter narrows the current search, country or hierarchy scope using those OpenBeta totals, a climbing area page has country-to-area breadcrumbs and its direct sub-areas, and search still checks every published leaf record. 222 records publish only a whole-degree coordinate and 3 publish 0,0; they keep their pages but are not placed on the globe or used for distance. [Hierarchy notes](docs/climbing-hierarchy.md). **Caves** holds 502 public-access cave records built from 554 entrances across 57 countries. The catalogue has 72,951 rows: 72,892 OpenStreetMap entrances plus 59 Wikidata show caves the extract lacked. A deterministic identity audit and a separate public-access audit publish only records that pass both; 435 Wikidata show caves link to a mapped entrance, 38 remain unresolved rather than merged with a nearby cave, and 8 park, reserve or memorial items are excluded. A cave page lists its mapped entrances, its access evidence and the website, operator, opening hours, phone, address and wheelchair tags the source publishes; the caves are an optional clustered globe layer searchable in Discover. [Audit notes](docs/cave-audit.md). **Summits** holds 6,328 sourced summit objectives — 1,475 publisher-list records plus a 4,853-record global Wikidata index — with search, list and ascent filters, sorting and detail pages; 965 of the global records carry a source-stated hike, scramble or mountaineering label, and the rest stay unclassified. The range name each source records groups them into 682 mountain-range pages at `/areas`, whose extent is the member coordinates and never a surveyed boundary. [Global index notes](docs/world-summits.md). **Water sports**, **Trails**, **Wheels** and **Via ferrata** are first-class Places categories beside climbing areas, caves and summits. They hold 18,976 source-verified places across 12 activities in 126 countries: kayaking, whitewater, tubing, surfing and scuba diving; hiking, backpacking, snowshoeing and horse riding; mountain biking and cycling; and via ferrata. Verified memberships are kayaking 696, whitewater 3,662, tubing 52, surfing 303, scuba diving 1,198, hiking 519, backpacking 287, snowshoeing 74, horse riding 4,662, mountain biking 2,244, cycling 3,540 and via ferrata 1,997. A long trail can be hiking and backpacking at once; a river can be both kayaking and whitewater. Records are sourced destinations, not facilities, rental desks, tour products or route guides; each carries a checked date and an access caveat. Every primary source resolves and mentions its activity; every record also has at least one non-OpenStreetMap outbound link for planning or learning more, while OpenStreetMap stays an audit source only. A global Search link opens the overlay from any page and searches all 18,976 activity places beside summits, climbing areas, caves, ranges and lists. Hiking Project and MTB Project bulk data is not imported: their public Data API closed in 2020 and onX does not grant new keys, so trails stay a selective set of named routes rather than every trail. This is a source-verified base, not a complete world inventory. [Activity notes](docs/activities.md). A climbing area page is a location, not a route inventory. The climbing-area, cave and summit tabs use three credited Wikimedia Commons place photographs; the four activity tabs use credited photographs of that activity. Place pages show a sourced photograph wherever the source identifies the place — 4,585 summit pages, 418 cave pages, 480 verified climbing-area pages and 671 activity pages — and a page without one shows a clearly labelled illustration for that activity, never a nearby or generic place. These are place photographs, not access or condition evidence, and user photo uploads are not supported. Signed-in climbers can submit a sourced place under CC0; a moderator reviews it before publication. Source dates are shown and flagged when they age, and a moderator can promote an approved community place only by adding an official source.
- **Saved** — private lists of catalogue peaks and routes plus saved climbing areas, caves and places, synced with the account; they never change publisher-list progress. A signed-in climber creates and edits them at `/collections`, which is the Saved tab.
- **Progress** — started-list rings, days out, climbing styles, ten launch marks, annual recaps, list completions and JSON/CSV export. Every publisher list keeps its own record page at `/lists/:slug`; the old `/lists` index redirects to `/progress`, which is the home of peak- and route-list progress.
- **Log** — quick log, history backfill, edit and delete, with a climbing style, custom non-catalogue climbs and date precision preserved.
- **Import** — documented CSV import with unmatched-row reporting and duplicate merge/keep/skip review.
- **Settings** — passkey account, name and units, sync status, local-record import, export and account deletion.

## Accounts and storage

Sign-in is a WebAuthn passkey (Face ID, Touch ID, Windows Hello or a security
key) plus a one-time recovery key shown at account creation. There is no
password, magic link or OAuth dependency. Profiles, records, sessions, passkeys
and recovery hashes live in a Cloudflare D1 database through the Freebuff Sites
deployment; the browser keeps only the session cookie (`HttpOnly`, `Secure`,
`SameSite=Lax`), the pre-account guest record in `localStorage` under
`terrane.record.v1`, and the guest elevation-unit preference under
`terrane.units.v1`. Signed-in accounts keep the unit preference on the profile.

A guest record can be merged into an account from Progress or Settings; it is
never uploaded implicitly. Export always remains available and account deletion
removes the profile, record, passkeys, sessions and recovery key.

Place contributions are separate from the private record. They live in D1, are
public only after a moderator approves them, and are published under CC0. Set
`MODERATOR_EMAILS` on the Worker to a comma-separated list of account emails;
local Vite development reads `TERRANE_MODERATOR_EMAILS`. New place discoveries
enter a separate candidate staging queue: automated checks can flag and rank
them, but a named moderator must approve and then publish them in two separate
actions. Candidates are never public or searchable. See
[candidate pipeline](docs/candidate-pipeline.md).

The Sites preview is the canonical account environment. Production is not
published. The Vercel build is a static mirror: catalogue and guest browsing
work, but it has no `/api/*` backend, so account creation and sign-in do not work
there. Passkeys are bound to their origin, so preview and production accounts
are separate even after production is published.

## Deployment

- **Preview (canonical):** `https://terrane-record-qvlmth-preview.freebuff.site` — Sites Worker, D1 and passkey API.
- **Production:** `https://terrane-record-qvlmth.freebuff.site` — not published; starts with an empty D1 database.
- **Vercel mirror:** `https://terrane-r2d2.vercel.app` — static SPA only. `vercel.json` rewrites non-API routes to `index.html` so reloads work; `/api/*` is deliberately excluded.

## Data

Every dataset, field, licence, refresh path and limitation is indexed in
[DATA.md](DATA.md). Only real sourced data is seeded. New Hampshire membership is from the AMC 2026
list via NH48.info; Colorado is 58 named fourteeners from 14ers.com with NGS
2024 elevations; the Munros are the SMC 282 list with DoBIH v18 facts (CC BY
4.0); the Adirondack 46 follows the 46ers list; the Catskills use the current
33-peak club list, not the old 35. The AMC's New England 67, New England Hundred
Highest and Northeast 115 reuse those summit records and add the missing Maine,
Vermont and Adirondack members. Georgia's 32 peaks come from the Georgia
Appalachian Trail Club's 4,000 Challenge, with USGS GNIS coordinates. California
uses the 12-summit 14,000-foot / 300-foot-prominence rule. The 50 state
highpoints follow the Highpointers Club and the USGS/Wikipedia elevation table,
including non-summit high points. The UIAA Alpine 4000ers are the 82-summit
catalogue, with parent coordinates used once where only a massif coordinate is
published. The UIAA-recognised fourteen eight-thousanders reuse Everest and K2
and add the other twelve. Both Seven Summits definitions are published: Bass
uses Kosciuszko, Messner uses Puncak Jaya; both Seven Second Summits definitions
are published too, with Townsend under Bass and Sumantri under Messner. The
Corbetts (222) and Donalds (89) follow SMC membership and share seven records;
the Wainwrights are the 214 fells in Wainwright's seven-volume guide; the 34
Furths add the SMC's 3,000 ft mountains outside Scotland and share four records
with the Wainwrights; the 231 Grahams share 23 lowland records with the Donalds.
All five use DoBIH v18.5 facts under CC BY 4.0. The Colorado 58/53/54 prominence
distinction, the Catskill 2021 revision and each continent variant are stated
rather than hidden. The catalogue has 6,328 peak objectives (1,475 publisher-list and 4,853 global index records), one editorial route
list, 51,580 published climbing area locations (from 52,627 source records), 554 public-access cave entrances in
502 cave records (from a 72,951-row catalogue) and 18,976 source-verified activity places
across 12 activities in 126 countries.
Tensleep Canyon adds twelve routes drawn from the USFS
Bighorn climbing inventory and placed on a verified USFS project-area page. A
route list is a curated selection, not a claim that every route at the area is
present. The climbing area catalogue adds 52,627 source records from OpenBeta's open
index (CC0 1.0), checked 5 December 2026; the admission audit publishes 51,580
of them. 38,608 carry a Mountain Project area id and link straight to that
area, while the rest link to a Mountain Project name search. 628 are independently verified: the cleaned name is the
exact English Wikipedia title, the Wikidata item is within 2 km of the mapped
point, the item is not a settlement, and the article is categorised as a
climbing area or a climbable landform. That is identity evidence, not an
access, route or safety check. 4,032 records are source-only because OpenBeta
records no climb total; they stay published and are not called verified. The other 1,047 source records are quarantined: 884 are synthetic source rows
with no directory or activity evidence, 119 have a known
closure/private/no-access rule, 23 are facility or tour products and 21 are
editorial test/placeholder rows. They stay in the source shards with audit code 0 and have no public page. Mountain Project's own about page reports 83,635 areas,
so those direct ids cover 46% of its area count; the rest is not in OpenBeta's
open index and is not claimed here. Each climbing area also carries its parent link,
so an area page lists its direct sub-areas. OpenBeta's discipline aggregate is kept
too: 47,363 records name at least one of trad, sport, bouldering, ice, mixed,
alpine, aid or top rope, while the rest say the style is not recorded. 47,366
records have a recorded climb under the area or a descendant; 182 contain
activity only in a sub-area; 4,032 are directory-linked source-only records or active containers. 99 records carry no region. Coordinates are classified rather than trusted blindly:
222 records publish a whole-degree point such as 54, -2 and 3 publish 0,0, so
they keep their pages but are not placed on the globe or measured from. The
records are location-only; no route, grade or description is imported. 480
verified records carry a credited Wikimedia Commons photograph; every other
climbing page uses a clearly labelled climbing-area illustration rather than a
nearby or parent-area image. Mountain Project's terms prohibit crawling its site, so the
ids come from OpenBeta rather than mountainproject.com. The cave catalogue adds
72,892 mapped entrances from OpenStreetMap's `natural=cave_entrance` records
(ODbL 1.0), read from Cave World Map's monthly extract and checked on 30
November 2026. The sync groups them into 71,219 source records when entrances
share a Wikipedia/Wikidata item or a name within 2 km; 1,244 records have more
than one entrance. 51,974 entrances are named and 64,900 carry an exact OSM
element link. A deterministic identity audit and a separate public-access audit
publish only records that pass both. The access snapshot is Wikidata's
`show cave` class (Q2232001, CC0 1.0), 547 items checked 4 December 2026;
435 link to a mapped entrance, 59 are added as their own record because the OSM
extract has no entrance within 2 km, and 38 remain unresolved rather than
merged on a guess. The public result is 502 records and 554 entrances across 57
countries: 39 records carry destination evidence and 463 have a credible cave
identity. Opening hours, a wheelchair tag, a website or a nearby entrance are
not access evidence; only the show-cave item or explicit visitor text is. Each
cave page lists its entrances, its access evidence, its automated identity label
and the outbound Wikipedia, Wikidata, website, operator, opening hours, phone,
address and wheelchair links where the source records them; the OpenStreetMap
element stays an audit record, not a destination link. The layer is a
public-access cave index, not a cave survey or opening check: it carries no
length, depth, difficulty or safety claim, and access evidence is not permission
to enter. The activity layer is a source-verified set of 18,976 public destinations
across kayaking, whitewater, tubing, surfing, scuba diving, hiking,
backpacking, snowshoeing, horse riding, mountain biking, cycling and via
ferrata. Water sports, Trails, Wheels and Via
ferrata are separate Places categories; there is no generic Activities tab.
Every record has a named source, a checked date, a coordinate and an access
caveat; the audit rejects facility and tour-product names, duplicate identities,
missing sources and 0,0 points. The 1,132 hand-reviewed records keep their
Wikipedia/Wikidata, official-page and OpenStreetMap sources; the 17,844-record
expansion is generated from named OpenStreetMap features and routes under ODbL
1.0. Every primary source is re-fetched by the audit and must mention its
activity. The expansion also feeds one combined globe layer covering all four
categories.
Coordinates locate the destination, not a surveyed trailhead or
route line, and the layer is not a route guide, booking product, live-condition
report or legal-access audit. Run `npm run audit:activities` after a change. The
separate mountain discovery pass stages 350
Wikidata-derived candidates across 120 countries for human review and publishes
**0**; they are not part of the public summit catalogue, search or globe. See
[mountain discovery](docs/mountain-discovery.md). Rock, bouldering, ice and mixed,
scrambling and cave trips remain disciplines of an objective, not separate route
catalogues; those appear only when a sourced list exists, so no empty discipline
tab is published. The earlier
46-record OpenBeta pilot was replaced by the full 52,627-source-record climbing
area catalogue on 30 November 2026; the admission audit publishes 51,580. Your private log can also add a climbing style — Summit,
Scramble, Mountaineering, Trad, Sport, Multipitch, Big wall, Boulder, Ice, Mixed
or Cave — and custom non-catalogue climbs such as boulder problems, crag routes
or cave trips;
those are personal record entries, not sourced facts and not list progress. See [docs/data-sources.md](docs/data-sources.md)
and the in-app `/about/data` page.

## Commands

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3001 --strictPort
npm test
npx tsc -b
npm run build
npm run sync:spots
npm run sync:climbing-verification
npm run audit:climbing-spots
npm run audit:activities
npm run sync:cave-access
npm run sync:caves
npm run sync:photos
npm run sync:cave-photos
npm run sync:climbing-photos
npm run discover:mountains
node scripts/check-data-freshness.mjs
```

`npm run sync:spots` refreshes `data/climbing-spots` from OpenBeta; the daily
GitHub workflow runs it, validates the rebuilt catalogue with the full test
suite and commits the changed shards. It reads `data/climbing-verification.json`
and applies the audit in-process. `npm run sync:climbing-verification` refreshes
that snapshot weekly (rechecking every verified record and the next 1,500 mapped
catalogue keys), and `npm run audit:climbing-spots` relabels the shards, meta and
audit report from the snapshot. `npm run sync:caves` refreshes `data/caves`
from the monthly OpenStreetMap-derived cave extract; the Sunday workflow runs
`npm run sync:cave-access` first, and the script refuses to replace the
catalogue below 60,000 entrances, 60,000 cave records or 400 public-access
records. `npm run sync:cave-access` refreshes the Wikidata show-cave snapshot
from SPARQL and is safe to re-run. A daily freshness check fails if the generated dates stop
advancing. The schedule, alarms and manual publisher-list review are in
[docs/data-refresh.md](docs/data-refresh.md). `npm run sync:photos` resolves a credited Wikimedia Commons photograph for every
summit the source illustrates — the Wikidata image (P18), the lead image of the
same verified article, or the image of a Wikipedia article confirmed by
coordinate and elevation — and writes the sharded `src/data/placePhotos`
modules. `npm run sync:cave-photos` does the same for public-access cave records whose
OSM tags or access match name a Wikidata item or Wikipedia article, and
`npm run sync:climbing-photos` for verified climbing areas whose exact article
title sits within 2 km of the mapped point and whose item type is not a
settlement. `npm run sync:activity-photos` resolves exact-name activity
photographs only from a coordinate-bearing Wikidata item with a non-settlement
type and a distinctive name match; it accepted 671 of 2,390 candidates. Place
photographs are not mirrored, so they are served from Wikimedia's thumbnail
hosts and each credit links the Commons file page; the twelve activity
illustrations are the exception and live in `public/photos/`. The syncs also
clean the free-text Commons Artist field down to the photographer and any
derivative work. `npm run discover:mountains` runs
the bounded Wikidata discovery query, writes a private review shortlist and a
report, and deliberately publishes nothing; see
[mountain discovery](docs/mountain-discovery.md). `npm run build`
typechecks, builds the SPA and bundles the Sites Worker into
`dist-worker/index.js`; `freebuff.deploy.json` is the deploy manifest. The
client-only `npm run dev` keeps guest browsing but has no D1 binding, so account
flows are exercised on the deployed Site preview.

Node 20+ is required. The globe uses MapLibre, the blue-hour OpenFreeMap style
and public Mapzen terrarium terrain; allow a few seconds for the first render.
MapLibre is a separate lazy-loaded chunk, so the production build warns about
its chunk size.

## Documentation

- [Product direction](docs/product-direction.md) — current direction, gap against the shipped build and the ordered rebuild plan.
- [Product plan](docs/product-plan.md) — phase record of the shipped list-and-record build, its goals, gates and decisions.
- [Runbook](docs/runbook.md) — deployment, storage, account recovery, data changes and verification.
- [Data sources](docs/data-sources.md) — list provenance, licences and CSV format.
- [Mountain discovery](docs/mountain-discovery.md) — Wikidata source assessment, qualification rules and the private review queue.
- [POI verification](docs/poi-verification.md) — catalogue-wide evidence rules, quarantine counts, published spot checks and the weekly regression gate.
- [Climbing verification](docs/climbing-verification.md) — the 628-record independent tier, the directory-linked source-only policy and the weekly refresh.
- [Activity places](docs/activities.md) — the 18,976-place source-verified set, its four categories, OpenStreetMap expansion, sources, access caveat and online audit.
- [Future discipline ingestion](docs/discipline-ingestion.md) — source, admission and pilot contracts for future climbing disciplines; no records imported.
- [Experiences plan](docs/experiences-plan.md) — hand-curated editorial itineraries through published records; admission rules and no generated index.
- [Coverage plan](docs/coverage-plan.md) — the order of work for completing places and lists, with the current inventory and coverage ledger.

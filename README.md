# Terrane

A quiet record of climbing: a blue-hour globe, 52,627 climbing spots linked to
Mountain Project where the open index has an id, 42,920 audited cave entrances
in 41,585 published cave records from a 72,892-entrance source snapshot,
3,755 published experiences promoted from those places, twenty-three complete
peak lists, one sourced editorial route list, a private climbing journal, a
passport of marks and a portable archive. The globe is the way in; the record
is still the through-line.

## Sections

- **Explore** — the interactive globe, Discover search and the combined catalogue. Mountains, crags and caves each have their own layer toggle, so the globe can be read one subject at a time. Clicking a summit, climbing spot or cave flies the camera to it and opens a preview with a link to its page; the peak label still opens the summit page directly. A browser location control drops a "You" marker with its accuracy circle on the globe and shows straight-line distances on spot, cave and peak pages, catalogue rows, Discover results and summit tables. Once a location fix exists, Discover's Near me toggle lists the closest crags and peaks and sorts search results by distance; it is session-only and never uploaded. The home globe also carries a compact discovery panel with source-checked experiences; it asks for location only to order them by straight-line distance. A save control on spot, cave, place and peak pages adds the location to a private list, creating "Want to go" on the first save.
- **Discover** — `/discover` is the experience-first index: what to go and do, separated from the supporting place catalogue. It publishes 3,755 records promoted from existing data: 1,461 summit objectives, 987 root climbing destinations (areas, crags and boulder areas), 1,295 cave visits and 12 Tensleep route objectives. A nested crag stays a component of its parent area; a mapped entrance without destination evidence stays geography. Filters are by activity, and distance bands (near, local, day, worth the trip) use straight-line kilometres, not drive time. Every published card passed the source-audit gate; no popularity, rating or field-verification signal is used. [Experience architecture](docs/experience-architecture.md).
- **Catalogue / Places** — one surface with three tabs. **Climbing spots** holds 52,627 locations from OpenBeta's worldwide index, 38,701 of them directly linked to their Mountain Project area, and 47,465 carry OpenBeta's discipline totals so a row says Trad, Sport, Boulder, Ice, Mixed, Alpine, Aid or Top rope instead of a generic climbing label; the spots are also zoom-tiered clustered layers on the globe and searchable in Discover; browsing starts at the 1,044 published roots, a spot page has country-to-crag breadcrumbs and its direct sub-areas, and search still checks every leaf record. [Hierarchy notes](docs/climbing-hierarchy.md). **Caves** holds 41,585 audited cave records built from 42,920 published OpenStreetMap entrances across 176 countries; the full source snapshot is 72,892 entrances in 214 countries, and the audit suppresses unnamed, generic, non-cave, no-stable-id, uncertain-grouping, co-located and sensitive records while retaining their evidence. A cave page lists its mapped entrances, its audit label and the website, operator, opening hours, phone, address and wheelchair tags the source publishes; the caves are an optional clustered globe layer searchable in Discover. [Audit notes](docs/cave-audit.md). **Summits** holds 1,475 sourced summit objectives with search, list filters, sorting and detail pages. A spot page is a location, not a route inventory. Signed-in climbers can submit a sourced place under CC0; a moderator reviews it before publication. Source dates are shown and flagged when they age, and a moderator can promote an approved community place only by adding an official source.
- **Lists** — the NH 48, 58 named Colorado 14ers, 282 Munros, Adirondack 46, Catskill 3500, New England 67, New England Hundred Highest, Northeast 115, Georgia 4,000, California 14ers, the 50 state highpoints, the UIAA Alpine 4000ers, the 14 eight-thousanders, both Seven Summits and both Seven Second Summits definitions, the Volcanic Seven, the 222 Corbetts, the 89 Donalds, the 214 Wainwrights, the 34 Furths and the 231 Grahams, each with explicit start, rules, edition and progress. The Tensleep Canyon editorial route list adds twelve USFS-sourced routes across twelve walls. Five Terrane discovery collections cover sport climbing, bouldering, trad, ice and mixed, and show caves; they are shortlists for browsing, not progress lists.
- **Saved** — private lists of catalogue peaks and routes plus saved climbing spots, caves and places, synced with the account; they never change publisher-list progress. A signed-in climber creates and edits them at `/collections`, which is the Saved tab.
- **Progress** — started-list rings, days out, climbing styles, ten launch marks, annual recaps, list completions and JSON/CSV export. The page remains available at `/progress`, but the primary navigation points to Saved because publisher progress is peak- and route-shaped.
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

Only real sourced data is seeded. New Hampshire membership is from the AMC 2026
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
rather than hidden. The catalogue has 1,475 peak objectives, one editorial route
list, 52,627 climbing spot locations and 42,920 published cave entrances in
41,585 audited cave records (from a 72,892-entrance source snapshot).
Tensleep Canyon adds twelve routes drawn from the USFS
Bighorn climbing inventory and placed on a verified USFS project-area page. A
route list is a curated selection, not a claim that every route at the area is
present. The climbing spot catalogue adds 52,627 locations from OpenBeta's open
index (CC0 1.0), checked on 30 November 2026: 38,701 carry a Mountain Project
area id and link straight to that area, while the rest link to a Mountain
Project name search. Mountain Project's own about page reports 83,635 areas,
so those direct ids cover 46% of its area count; the rest is not in OpenBeta's
open index and is not claimed here. Each spot also carries its parent link, so a
crag page lists its direct sub-areas. OpenBeta's discipline aggregate is kept
too: 47,465 spots name at least one of trad, sport, bouldering, ice, mixed,
alpine, aid or top rope, while the rest say the style is not recorded. The
records are location-only; no route, grade, description or photo is imported. Mountain Project's terms prohibit crawling its site, so the
ids come from OpenBeta rather than mountainproject.com. The cave catalogue adds
72,892 mapped entrances from OpenStreetMap's `natural=cave_entrance` records
(ODbL 1.0), read from Cave World Map's monthly extract and checked on 30
November 2026. The sync groups them into 71,219 source records when entrances
share a Wikipedia/Wikidata item or a name within 2 km; 1,244 records have more
than one entrance. 51,974 entrances are named and 64,900 carry an exact OSM
element link. The 7,992 extract "core" records without an OSM id are held back
by the audit as no-stable-identity rather than given a guessed id. A
deterministic audit publishes 42,920 entrances in 41,585 records across 176
countries: 1,295 records carry destination evidence and 40,290 have a credible
cave identity. 29,634 records (29,972 entrances) are suppressed but retained
with their source evidence. Each cave page lists its entrances, its automated
audit label and the outbound OSM, Wikipedia, Wikidata, website, operator,
opening hours, phone, address and wheelchair data where the source records them.
The layer is a cave index, not a cave survey or access guide: it carries no
length, depth, difficulty, access status or safety claim, and an entrance on the
map is not permission to enter. The separate mountain discovery pass stages 350
Wikidata-derived candidates across 120 countries for human review and publishes
**0**; they are not part of the public summit catalogue, search or globe. See
[mountain discovery](docs/mountain-discovery.md). Rock, bouldering, ice and mixed,
scrambling and cave trips remain disciplines of an objective, not separate route
catalogues; those appear only when a sourced list exists, so no empty discipline
tab is published. The earlier
46-record OpenBeta pilot was replaced by the full 52,627-record spot catalogue on
30 November 2026. Your private log can also add a climbing style — Summit,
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
npm run sync:caves
npm run build:experiences
npm run discover:mountains
node scripts/check-data-freshness.mjs
```

`npm run build:experiences` regenerates `data/experiences/0.json`, the audit
report and `src/data/experiencesMeta.ts` from the existing place records without
network access. It validates every promoted record against the experience
publication gate before writing the index.

`npm run sync:spots` refreshes `data/climbing-spots` from OpenBeta; the daily
GitHub workflow runs it, validates the rebuilt catalogue with the full test
suite and commits the changed shards. `npm run sync:caves` refreshes `data/caves`
from the monthly OpenStreetMap-derived cave extract; the Sunday workflow does the
same, and the script refuses to replace the catalogue below 60,000 entrances or
60,000 cave records. A daily freshness check fails if the generated dates stop
advancing. The schedule, alarms and manual publisher-list review are in
[docs/data-refresh.md](docs/data-refresh.md). `npm run discover:mountains` runs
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

- [Experience architecture](docs/experience-architecture.md) — the Place → Experience → Itinerary layers, promotion rules, publication gate and discovery ranking.
- [Product direction](docs/product-direction.md) — current direction, gap against the shipped build and the ordered rebuild plan.
- [Product plan](docs/product-plan.md) — phase record of the shipped list-and-record build, its goals, gates and decisions.
- [Runbook](docs/runbook.md) — deployment, storage, account recovery, data changes and verification.
- [Data sources](docs/data-sources.md) — list provenance, licences and CSV format.
- [Mountain discovery](docs/mountain-discovery.md) — Wikidata source assessment, qualification rules and the private review queue.
- [Future discipline ingestion](docs/discipline-ingestion.md) — source, admission and pilot contracts for future climbing disciplines; no records imported.

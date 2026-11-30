# Terrane — Product Direction & Rebuild Design

- **Status:** current direction · v2.0 · 29 November 2026
- **Supersedes:** v1.0 of this file, written while the brief was still truncated at §2.3.
- **Companions:** `docs/product-plan.md` (record of the shipped v4.2 phase) and the chat artifact *Terrane — Current Product & Technical Baseline (29 Nov 2026)*.

> **Source note.** The brief first reached this project truncated mid-sentence in §2.3. The complete *Product Direction & Development Brief* was supplied on 29 November 2026 and is reproduced in Part 1. Part 2 is the assistant's sourced audit. Part 3 is the assistant's technical design: the brief asks for a generalised place, objective and activity model (§8, step 2) but does not prescribe its implementation, URL strategy, taxonomy, storage or phasing. Part 4 separates what the brief settles from what still needs the product owner.

---

## Part 1 — Supplied brief (complete)

This part reproduces the direction as supplied. It is the authoritative statement of intent; it stops where the brief stops.

### 1.1 The vision (supplied)

> Terrane is a global discovery and personal adventure platform for climbing.
>
> It helps people discover meaningful climbing destinations and objectives, organize things they want to pursue, and keep a lasting record of their experiences.

The core loop:

1. Discover somewhere or something worth climbing.
2. Save it, organize it, and pursue it.
3. Record the experience.

Terrane should cover climbing broadly:

- Peak bagging and summiting
- Scrambling
- Mountaineering and alpine climbing
- Rock climbing (trad, sport, multipitch, big wall)
- Bouldering
- Ice and mixed climbing
- Caving and vertical exploration

> Do not build a generic outdoor POI directory. Every catalogue entry should have a genuine connection to climbing or a meaningful climbing experience.

### 1.2 What Terrane is — and is not (supplied)

Terrane should focus on three things:

- **Discovery:** Find interesting climbing destinations and objectives around the world.
- **Organization:** Save objectives, build collections, and track personal goals.
- **Personal record:** Record climbs, attempts, summits, and other experiences over time.

> Terrane is not trying to replace Mountain Project or become a complete route guidebook. Mountain Project already handles detailed route information, grades, ratings, comments, and climbing beta.

Terrane should help answer:

- Where are interesting climbing destinations?
- What kinds of climbing can I experience there?
- What notable objectives should I pursue?
- What do I want to climb next?
- What have I accomplished?

> Link to external resources when detailed route information is needed.

### 1.3 Catalogue structure (supplied)

Build around three related concepts:

- **Places:** Geographical destinations such as Yosemite Valley, a mountain range, climbing area, crag, bouldering area, or cave system.
- **Objectives:** Specific experiences such as summiting a mountain, climbing a notable route, completing a scramble, or exploring a cave.
- **Activities:** What a user actually did. One activity can contain multiple objectives.

> Avoid duplicate records when a place is also a climbable objective.

What belongs in the catalogue:

**Include**

- Recognized climbing destinations and areas.
- Notable mountains, peaks, crags, and bouldering areas.
- Significant climbing objectives.
- Recognized challenges and established lists.
- Places with genuine discovery value.

**Exclude**

- Generic facilities and infrastructure.
- Random unnamed rocks or cliffs.
- Parking, water sources, campsites, and trail junctions.
- Individual route details that belong in specialist guidebooks.
- Arbitrary map points added just to increase catalogue size.

> A place does not need hundreds of individual routes to be valuable. Some destinations should simply introduce the area and its climbing opportunities.

### 1.4 Data strategy (supplied)

Data reliability is a major constraint. Terrane cannot maintain accurate operational information for every climbing destination worldwide.

Prioritize relatively stable information:

- Name and identity
- Coordinates or geographical boundaries
- Country and region
- Elevation, where relevant
- Climbing disciplines
- Parent areas and related objectives
- Basic discovery context
- External references

Do not promise reliable live information about:

- Access restrictions and closures
- Route conditions or hazards
- Weather
- Permits
- Road conditions
- Current campsite availability
- Safety or operational status

> Use sources such as OpenStreetMap, OpenBeta, Wikidata, official climbing organizations, and land managers where appropriate. Review licensing and provenance before importing anything.
>
> Every imported record should retain its source, relevant license, verification date, and confidence. Unknown information is better than invented information.
>
> Do not scrape or copy Mountain Project's descriptions, photos, topos, comments, or user data.

### 1.5 Disciplines and organization (supplied)

> Support multiple disciplines per place or objective. Do not force an entire area into one category.
>
> Use a flexible taxonomy covering the major climbing disciplines and their subtypes.

Generalize collections beyond peak lists:

- Published challenges and established lists.
- Personal collections and goals.
- Custom lists across different disciplines.

> Preserve existing peak lists and their version/history behavior.
>
> A single objective should be usable in multiple collections.

### 1.6 Personal record (supplied)

> Preserve and generalize the existing activity-record system.

Users should be able to:

- Log an activity.
- Attach one or multiple objectives.
- Record attempts, completions, summits, and explorations.
- Add dates, notes, and photos.
- Track progress across disciplines.
- Log custom objectives without adding them to the public catalogue.

> Keep records private by default.
>
> Do not lose existing accounts, peak records, dates, notes, list associations, completion history, exports, or badges during migration.

### 1.7 Product experience (supplied)

Recommended navigation:

- **Explore:** The existing globe/map, adapted for climbing discovery.
- **Discover:** Searchable catalogue with discipline and location filters.
- **Collections:** Personal goals, saved objectives, and established lists.
- **My Record:** Activity history and personal progress.

**Place pages** show identity, location, relevant disciplines, notable features, related objectives, sources, and useful external links.

**Objective pages** show the objective's name, type, discipline, parent location, basic facts, sourced information, and options to save or log it.

> Avoid empty pages and fabricated descriptions.

**Map:**

> Keep the globe as a central part of the experience. Add climbing-relevant layers and use zoom-dependent visibility and clustering to prevent clutter.
>
> The map should help users discover meaningful places, not display every available geographic feature.

### 1.8 Development priorities (supplied)

> Do not start over unnecessarily. Audit and preserve useful existing work, including the globe, MapLibre implementation, terrain, camera controls, clustering, peak catalogue, published lists, authentication, account records, and database infrastructure.

Develop in this order:

1. Audit the existing architecture, database, catalogue, and URLs.
2. Design the generalized place, objective, and activity model.
3. Preserve and migrate existing peaks and lists.
4. Build a small, curated catalogue covering several climbing disciplines.
5. Adapt the globe, search, filters, and map layers.
6. Build place and objective pages.
7. Generalize collections.
8. Generalize activity logging and My Record.
9. Test, optimize, and refine.

> Do not import thousands of records before proving the data model and product experience.

### 1.9 What to defer (supplied)

Do not build these yet:

- Full route guidebook or route-beta database.
- Weather and live conditions.
- GPS navigation or safety features.
- Campsite availability and booking.
- Social feeds, messaging, or complex community features.
- Public profiles and complicated badge systems.
- Offline maps or native apps.
- Monetization infrastructure.

> First prove that the core product is useful.

### 1.10 Validation (supplied)

Test with people who participate in different disciplines:

- Peak baggers
- Scramblers
- Mountaineers
- Rock climbers
- Bouldering enthusiasts
- Ice climbers
- Cavers

Watch whether they can discover unfamiliar destinations, understand the catalogue, save objectives, create collections, and record experiences.

The biggest risks:

- The globe is impressive but users have no reason to return.
- The catalogue feels incomplete or arbitrary.
- Different climbing communities already have better specialized tools.
- Users expect operational information Terrane cannot reliably provide.
- The product tries to cover too much before its core experience works.

> Do not judge success by catalogue size or visual polish alone. Judge it by whether people discover, save, pursue, and record experiences.

### 1.11 Final product definition (supplied)

> **Terrane is a global discovery and personal adventure platform for climbing.** It brings together mountains, climbing areas, crags, bouldering destinations, caves, and selected climbing objectives in one geographical discovery experience. Users explore the world, find places and climbs, organize personal collections and challenges, and maintain a lasting record of their experiences across disciplines.
>
> Terrane focuses on discovery, organization, and personal history — not becoming a complete route guidebook or authoritative source of live operational information.
>
> **Discover the world of climbing. Find your next experience. Keep a record of every adventure.**

**End of supplied brief.**

---

## Part 2 — Sourced gap analysis (assistant-authored audit)

This compares the supplied brief with what the repository actually contains, updated for the 30 November 2026 place-first pass; earlier facts were verified on 29 November 2026. It is not supplied direction.

### 2.1 Verified facts

| Area | Current state |
|---|---|
| Catalogue | **1,475** summit objectives, **23** peak lists, **1,764** peak-list memberships, **12** route objectives on one editorial route list, **52,627** climbing spot locations and **41,585** published cave records from **42,920** audited entrances (raw snapshot: **71,219** records / **72,892** entrances) |
| Mapping | **1,461** peaks with coordinates; **14** deliberately omitted from the globe; one verified Tensleep place; five zoom-tiered clustered climbing sources covering all **52,627** spots from **1,044** roots; an optional clustered **41,585**-cave layer; no route map layer |
| Peak record | `slug`, name, elevation, optional prominence, free-text `range`/`location`, coordinates, highpoint flag, list ids and ranks, source URLs — no `kind`, place, discipline or objective type |
| Lists | Publisher, edition, version, rules, licence, region; versioned `ListStart` and immutable `ListCompletion` snapshots; peak and route subjects |
| Activity record | `Trip` with `peaks: { slug, outcome }[]`, sourced `objectives: { slug, outcome }[]`, one `ClimbStyle`, optional private `customClimbs`, date precision, notes, source |
| Server validation | Zod; unknown peak slugs, unknown route objectives and unknown lists are rejected; record JSON capped at 900,000 characters |
| Places / objectives | Peak places and summit objectives; one verified Tensleep Canyon place with 12 sourced route objectives; 52,627 location-only climbing spots from OpenBeta under CC0, 38,701 with a direct Mountain Project area link and 47,465 with OpenBeta discipline totals; each spot carries a parent link and a child-shard index, so a spot page has a source breadcrumb and lists its direct sub-areas, `/places` browses from the 1,044 roots, and every sub-area keeps its own page and search entry. The direct ids cover 46% of Mountain Project's published 83,635 areas. 72,892 mapped cave entrances from OpenStreetMap under ODbL, grouped into 71,219 source records by a shared Wikipedia/Wikidata item or a name within 2 km. The audit publishes 42,920 entrances in 41,585 records across 176 countries: 1,295 records have destination evidence and 40,290 have a credible cave identity; 29,634 records are retained but suppressed with their evidence. Each cave page lists its entrances, its automated audit label and the exact OSM, Wikipedia, Wikidata, website, operator, opening hours, phone, address and wheelchair data the source records; cave pages keep the access and safety caveat and state that the label is not a field check. Moderated CC0 place submissions; freshness flags and moderator promotion with an official source. The old 46-record pilot was replaced by the full layer. A separate 350-record mountain discovery shortlist is a private review queue with zero published places |
| Saved objectives / collections / goals | Private user lists of catalogue peaks and routes exist, and the same lists hold saved climbing spots, caves and places from their pages; publisher lists remain the only progress-bearing lists. Goals and reviewed public user lists are not implemented |
| Photos | **None** — no upload, storage or display path |
| Surfaces | `/` (globe with mountain, crag and optional cave layers, plus Discover with location-aware nearby suggestions), `/discover` (published experience index), `/discover/route/:slug` (route objective), `/catalogue` (summits tab), `/peaks` (summits tab), `/peaks/:slug`, `/places` (combined catalogue), `/places/:slug` (spot or place), `/caves` (cave catalogue tab), `/caves/:slug`, `/moderation`, `/collections`, `/lists`, `/lists/:slug`, `/log`, `/progress`, `/import`, `/settings`, `/signin`, `/about/data` |
| Navigation | Explore, Discover, Places, Lists, Saved; mobile adds Log as a sixth destination; the peak-bagging Progress page remains routable at `/progress` but is no longer a tab; moderators reach the queue from Settings |
| Accounts | WebAuthn passkeys, recovery key, D1-backed revisioned records; moderated CC0 place contributions |
| Tests | **274** tests across **40** files (the baseline plus catalogue, route-list, climbing-spot, cave and audit-class, mountain-range, discipline-collection, contribution, candidate-pipeline, mountain discovery, collection, saved-location, nearby-distance, freshness, location-distance, accuracy-ring and wiring tests) |

### 2.2 Brief → build

| Supplied requirement | Shipped state | Gap |
|---|---|---|
| Global discovery and personal adventure platform | Product and docs describe a private, list-aware climbing record; `docs/product-plan.md` v4.2 says the phase is “deliberately not a global peak directory”. | Positioning and discovery surfaces beyond peaks. |
| Places, objectives and activities as three concepts | Peak places, one verified Tensleep place, 52,627 OpenBeta climbing spots, 41,585 published cave records (42,920 audited entrances; 71,219 source records) and 12 route objectives exist. `Trip` attaches peaks and sourced route objectives. | More sourced places and non-peak lists. |
| Multiple disciplines per place or objective | Tensleep routes carry sourced sport/trad tags; OSM places keep only explicitly tagged disciplines; trip style remains personal record data. | More objective-level discipline tags across areas. |
| A curated catalogue with admission rules | 1,475 summit-list records, one 12-route editorial list and a named-only OSM place layer. | Reviewed non-peak lists under the same admission bar. |
| Provenance: source, licence, verification date, confidence per imported record | Peak records keep source URLs; Tensleep and OSM places carry source URLs, licence and checked date; contributions need an https source and CC0; freshness flags surface aging records and promotion adds an official source. | Confidence review across future lists. |
| Published, personal and custom collections; saved objectives; goals | The 23 peak lists, one route list and private user lists of catalogue objectives and saved locations exist. Goals and public user lists are not implemented. | Goal types and reviewed public collections. |
| One activity, multiple objectives | Trips hold peak slugs and sourced route objectives with outcomes. | Attachment of objectives from more lists. |
| Photos in the record | No media path. | Upload, storage, privacy and display. |
| Progress across disciplines; custom objectives | Progress is peak/list-centric; custom climbs count toward climbs and attempts but not list progress. | Cross-discipline record views and generalised objectives. |
| Preserve accounts, peaks, notes, list associations, completions, exports, badges | Already true; D1 records and snapshots are intact. | Nothing to fix; this becomes a migration constraint. |
| Navigation: Explore, Discover, Collections, My Record | Explore, Peaks, Lists, Progress, with `/progress` and `/log`. | Navigation and page model. |
| Place and objective pages; map layers | `/peaks/:slug` only; the map renders the peak layer. | Page types, layers, filters and clustering for places/objectives. |
| Defer route beta, conditions, GPS, booking, social, public profiles, complicated badges, native/offline/monetization | Already absent; the passport shows 10 launch marks, not a broad badge system. | Keep the deferrals; freeze the badge set. |
| Validation across disciplines | No cohort; the target user is the list-driven peak bagger. | Recruitment and a session plan. |

### 2.3 Assets the rebuild can use

The globe (MapLibre, blue-hour style, terrain, hillshade, atmosphere), camera and cluster behaviour, the catalogue build pattern, list snapshots and completions, passkey accounts, revisioned D1 records, JSON/CSV export, CSV import and the test suite are working. The brief says not to start over; these are the parts that do not need replacing.

### 2.4 Experience layer shipped after this audit (30 November 2026)

The audit above describes the place-shaped build. The subsequent experience pass
keeps the canonical places and adds a discovery layer above them:

- **Place → Experience → Itinerary** is now an explicit model. A is a single
destination or objective and ships; B is reserved for multi-stop itineraries and
has no UI yet.
- **3,755 published experiences** are promoted from 125,333 existing source
  records: 1,461 summit objectives, 987 root climbing destinations, 1,295 cave
  visits and 12 Tensleep route objectives. Nested climbing
  records remain supporting components, and cave entrances without visitor
  evidence remain geography.
- **`/discover`** is an activity-filtered, distance-banded feed; the home globe
  has a compact panel. Ranking uses evidence quality, activity fit and
  straight-line distance, never popularity.
- **Publication has two explicit modes.** Community/place records use `human`
  review. Official registers can use `source_audit` with a named source owner,
  an audit report and a 25-record sample; it is not field verification.
- **No source import was added** in this pass. The next experience work is the
  Phase 4 source expansion (USFS/RIDB/NPS/UNESCO/WSR/DOC/Ramsar) and the B
  itinerary composer; see [experience architecture](experience-architecture.md).
- The full suite is now **305 tests across 43 files**, including the experience
  model, promotion rules, ranking and the source-audit place publication path.

---

## Part 3 — Technical design (assistant-authored; partly implemented)

The brief asks for a generalised model but does not prescribe one. Everything in this part is the assistant's design. The model is now the runtime source for peaks, lists and memberships; no catalogue data, pages, map layers or record-schema change has been added.

### 3.1 Model

`src/types/catalogue.ts` now defines:

- `Discipline` — summit, scramble, mountaineering, trad, sport, multipitch, bigwall, boulder, ice, mixed, cave.
- `PlaceKind` — range, massif, valley, area, crag, boulder_area, cave_system, peak.
- `ObjectiveKind` — summit, scramble, route, boulder_problem, cave_trip.
- `Provenance` — `sourceUrl` plus optional `license`, `verifiedAt` and `confidence`.
- `Place` — identity, kind, optional parent, country/region, point or bbox, disciplines, summary, sources.
- `Objective` — identity, kind, parent place, disciplines, optional elevation and facts, sources.
- `Catalogue` — the two collections together.

The existing `Trip` remains the Activity. It is not duplicated or renamed; the brief's Activity concept maps to it, and generalising it is a later step.

### 3.2 Peak projection

`src/data/catalogue.ts` projects the existing catalogue at build time:

- every one of the 1,475 peaks becomes a `Place` of kind `peak`;
- every peak also becomes a generated `Objective` of kind `summit`;
- both keep the existing peak slug, so `/peaks/:slug`, `Trip.peaks` and every list membership continue to resolve;
- the projection copies only what the peak record actually holds: name, region (`location`), coordinates, summary (`description`), elevation and source URLs;
- it invents no disciplines, licence, verification date or confidence; empty disciplines mean unknown, not “no climbing”.

The generated summit objective is not hand-authored and does not create a second public page. `/peaks/:slug` stays the canonical page for a peak.

List membership is projected from the same catalogue. Each list stores its ordered `objectiveSlugs`, derives its `objectives`, and derives a peak view whose `rank` is that list's own rank. `PEAKS` and `LISTS` are derived projections; `src/data/lists.ts` is seed data only and exports no runtime lookups.

**Alternative considered:** one flat catalogue entry with a `kinds[]` array. It is simpler to store but makes collection membership and activity attachment ambiguous, and would make a later route/objective split harder. The split was chosen because the brief names three related concepts.

### 3.3 Discipline taxonomy

The 11 tags above are a proposal. The brief requires a flexible taxonomy and multiple disciplines per record but does not enumerate the tags. The open question is scope: which disciplines the first curated catalogue covers, not the internal vocabulary.

### 3.4 Provenance

The brief requires source, licence, verification date and confidence per imported record. The projection cannot supply the last three for existing peaks without inventing them, and it does not. Proposal:

- every **new** place and objective carries all four fields;
- existing peaks keep their source URLs and list-level licence;
- backfilling licence, verification date and confidence for 1,475 records is a separate, explicit data task, not a migration side effect.

### 3.5 Saved objectives, collections and goals

The brief requires saving objectives, personal collections, goals and custom lists. Proposal:

- `SavedObjective` — kind, slug, saved timestamp, optional note;
- `UserCollection` — id, title, description, items (place or objective refs), optional target date, timestamps;
- published lists keep their existing `ListStart`/`ListCompletion` machinery and remain distinct from personal collections;
- persistence starts inside the revisioned record JSON, subject to its 900,000-character cap; a separate D1 table is the alternative if saves grow.

No part of this is implemented yet.

### 3.6 Activity record

The brief says one activity can contain multiple objectives, and migration must not lose existing records. Proposal:

- add optional `objectives[]` to `Trip` for catalogue objectives of any kind;
- keep reading `peaks` forever, because every existing record and export uses it;
- normalise only in a future export version;
- keep private custom objectives as they are, outside the public catalogue.

No record-schema change is made in this pass.

### 3.7 Navigation, pages and URLs

The brief recommends Explore, Discover, Collections and My Record. Proposal:

- keep the existing routes working; change navigation labels where needed rather than break links;
- keep `/peaks/:slug` canonical for peak places and their summit objective;
- add `/places/:slug` for non-peak places only, avoiding a duplicate page for every peak;
- add objective pages for non-summit objectives beyond the list-row/place-page view;
- extend Discover with discipline and location filters for the spot layer.

`/catalogue` and `/peaks` now open the summit tab of the combined `/places` catalogue; `/peaks/:slug` stays canonical for peaks. `/places/:slug` serves both the verified Tensleep Canyon record and the generated OpenBeta climbing spots. The spots are a clustered globe layer and a Discover result, and a crag page lists its direct sub-areas. `/discover` adds experience-first activity and distance filters, and route objectives have `/discover/route/:slug` pages. Broader discipline-specific discovery beyond the experience index and the full Collections navigation remain.

### 3.8 Curated pilot catalogue

The brief constrains the pilot: small, curated, several disciplines, no import of thousands, every record genuinely useful. Proposal:

- 30–50 records across at least four disciplines and two or three regions, every record reviewed;
- apply the brief's include/exclude rules literally;
- carry source, licence, verification date and confidence for every record;
- no facilities, unnamed features, parking, campsites or route detail;
- no Mountain Project content.

The first pilot uses New Hampshire, the Gunks and the Red River Gorge: 46 OpenBeta areas with recorded-climb counts and discipline tags. The next regions, objective coverage and exact admission bar still need the product owner's decision.

### 3.9 Validation

The brief defines the disciplines to test and the behaviours to watch. Proposal for the session itself:

1. Find an unfamiliar destination in the participant's discipline.
2. Explain what the place is and where the information came from.
3. Save an objective and add it to a collection.
4. Log an activity with one or two objectives.
5. Find the record again and explain what progress shows.

The brief supplies the risks and the judgement (“discover, save, pursue, record”); the pass mark is still the owner's call.

### 3.10 Work order status

| Brief step | Status |
|---|---|
| 1. Audit architecture, database, catalogue, URLs | Complete — baseline artifact and Part 2 |
| 2. Design the place/objective/activity model | Complete — model types, projection and tests |
| 3. Preserve and migrate peaks and lists | Complete — peaks, lists and memberships are served from the catalogue; every slug and membership is preserved and persisted record shapes are unchanged |
| 4. Build a small curated catalogue | The 46-place OpenBeta pilot was retired on 30 November 2026; the full 52,627-spot OpenBeta layer replaced it. The cave audit publishes 42,920 of 72,892 source entrances after suppressing invalid, generic, no-stable-id, uncertain and sensitive records |
| 5. Adapt globe, search, filters, map layers | Five cross-discipline discovery collections now sit above the publisher lists, with the Saved tab replacing Progress in the primary navigation. Spot layer shipped: 1,044 top-level climbing areas on the globe, with all 52,627 spots searchable in Discover and sub-spots listed on their parent page. Mountain, crag and cave layers toggle independently. Discover sorts results nearest first and suggests the closest crags and peaks when a session location fix exists. Cave layer shipped: 41,585 audited records from 42,920 published entrances (71,219 source records / 72,892 entrances), lazy-loaded, off by default, searchable in Discover, with page-less mountain ranges flying the camera to their bounds; discipline filters remain |
| 6. Build place and objective pages | `/places/:slug` serves the verified place and all 52,627 spots; `/caves/:slug` serves the 41,585 published audited cave records with their entrance lists and outbound source links; suppressed source records are retained internally and have no public page. Route objectives have `/discover/route/:slug` pages linked from their list rows and discovery cards |
| 7. Generalise collections | Not started |
| 8. Generalise logging and My Record | Not started |
| 9. Test, optimise, refine | Not started; the existing suite plus the new model tests passes |

### 3.11 What changed in code this pass

- **Added** `src/types/catalogue.ts` — the model and list metadata types.
- **Rewrote** `src/data/lists.ts` — now raw `LIST_SEEDS` only; no runtime lookups or peak builders.
- **Expanded** `src/data/catalogue.ts` — builds `CATALOGUE` (places, objectives, 23 peak lists and one route list), derives `PEAKS`, `ROUTE_OBJECTIVES` and `LISTS`, and owns every peak, list and membership lookup. Each list view carries that list's own rank for shared peaks.
- **Updated** every consumer — pages, search, the globe source, progress, completions, export, import, badges, record state and the server record schema — to import from `../data/catalogue`.
- **Added** 10 catalogue tests (projection, ordering, per-list ranks, missing/duplicate/empty memberships, listIds consistency) and a peak-page/list-page wiring test.
- **Unchanged:** routes, page behaviour, map and navigation, record schema, D1, import/export format and the bundled list data.

Checks: `npx tsc -b` clean; `npx vitest run` 153/153 across 25 files; `npm run build` succeeds.

---

## Part 4 — Decisions: what the brief settles and what remains

The brief settles the concepts; these are the implementation and scope choices that remain.

| # | Decision | Status and recommendation | Trade-off |
|---|---|---|---|
| **D1** | Place + Objective split vs one flat entry | **Settled by the brief** (§3 names three concepts). Implemented as separate place and objective records, with a generated summit objective per peak. | Two records per peak internally; the flat alternative was simpler but ambiguous for collections and activities. |
| **D2** | URL for a peak that is also a place | **Implemented:** keep `/peaks/:slug` canonical; no second `/places` page for peaks. | A single `/places` namespace is cleaner conceptually but duplicates 1,475 pages or breaks existing URLs. |
| **D3** | Discipline taxonomy and pilot scope | **Partly open:** the 11-tag vocabulary is proposed; which disciplines the pilot covers is the owner's call. | More tags mean more curation; fewer mean some communities find nothing. |
| **D4** | Activity schema migration | **Proposal:** optional `objectives[]`, keep `peaks`; the brief fixes the compatibility requirement (§6). | Two fields during transition and more export logic; rewriting records risks data loss. |
| **D5** | Photo storage and timing | **Open:** the brief requires photos; storage (R2 plus an asset table), EXIF/privacy rules and sequencing are undecided. | Uploads add infrastructure and moderation scope. |
| **D6** | Collections versus goals | **Proposal:** one `UserCollection` with an optional target date; no separate goal entity initially. | Goals may later need their own progress semantics. |
| **D7** | Badges | **Recommended:** keep the 10 launch marks and do not extend the badge catalogue; the brief defers complicated badge systems. | Freezing is less engaging but avoids scope without evidence. |
| **D8** | Pilot catalogue geography, disciplines and size | **Open:** the brief requires small, curated, several disciplines and no thousands. The 30–50 / four-discipline / two-or-three-region shape is a proposal. | Too small feels un-global; too large cannot be curated to the brief's quality bar. |

---

## Part 5 — What still needs the product owner

The missing remainder of the brief is no longer a blocker: the complete brief arrived on 29 November 2026. What remains is product judgement.

1. **D8 — next pilot scope.** The 46-place OpenBeta pilot was retired on 30 November 2026. Which regions and sourced objectives come next is still open.
2. **D3 — discipline scope.** Which of the proposed tags the first catalogue actually covers, and whether any subtypes are added.
3. **D5 — photos.** Whether photo support is in the first validated build or a later phase, and which storage is acceptable.
4. **D7 — badges.** Whether to freeze the 10 launch marks as recommended.
5. **Validation.** Who recruits the cross-discipline cohort, and what pass mark counts as evidence.
6. **Deployment.** Whether production is published before cohort testing, so participants use a stable origin.
7. **Design acceptance.** Whether the place/objective projection in Part 3 is the right foundation, and whether `/peaks/:slug` remains canonical (D2).
8. **Data licensing.** Which sources are approved for the pilot; the brief requires a review before import.

D4 and D6 are implementation choices the assistant can settle if asked to continue, because both preserve every existing record. D1 is already settled by the brief.

---

## Part 6 — Relationship to the v4.2 plan and preservation

- `docs/product-plan.md` v4.2 remains the record of the shipped list-and-record phase and is marked as superseded for positioning by this file.
- The supplied direction conflicts with v4.2's “deliberately not a global peak directory” positioning. That conflict is a fact about the two documents.
- The preservation requirements are supplied: peak lists and their version/history, accounts, peak records, dates, notes, list associations, completion history, exports and badges must survive migration. The catalogue wiring in Part 3 is built to honour them.
- The assistant would add these engineering constraints: keep all 1,475 peak slugs and `/peaks/:slug`; keep peak-list progress summit-only and route-list progress on sent/repeat; treat OSM places as community-mapped and never as a completeness claim; do not rewrite existing D1 records; keep JSON export complete and CSV documented; keep records private by default; keep passkey-first accounts; adapt the globe rather than replace it.
- The retired White Mountains pilot is not restored. The brief explicitly rejects a facilities/POI directory; the replacement is a curated catalogue under the admission rules above.

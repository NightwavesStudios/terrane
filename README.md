# Terrane

A quiet way into climbing and high places: a blue-hour globe, sourced climbing
areas, via ferrata routes, alpine objectives and summit pages, with private saved
lists for planning what comes next.

Terrane is a discovery product, not a route guidebook, a personal logbook or a
generic outdoor directory. Every **shipped** record has a positive,
machine-recorded doability verdict: an exact public source that names the place
and shows that the activity or visit is possible, with no closure or no-access
signal. Records without that evidence are not rendered at all, and a bare
dataset id is never accepted as a citation.

## Current catalogue

The climbing source snapshot holds **49,592 audited rows**. The doability gate
ships **28,966 climbing areas**: published rows with hierarchy, discipline totals
and an exact source page. 9,142 rows own a map point and **9,109 are drawn** (33
have only a whole-degree coordinate). A crag's sections keep their page and add
their styles to the crag, so the map counts each crag once.

On top of the crag layer sit **2,061 via ferrata routes** and **463 alpine
objectives**, each with its own page and point. That is **11,633 climbing places**
on the globe. The summit layer publishes **6,314 summit pages**: 62 verified peak
activities, 2,364 source-only peak activities and 3,888 identity-only summit
records. The whole catalogue is **17,947 places**.

| Layer | Shipped | What it is |
|---|---:|---|
| Climbing areas | 28,966 published rows | OpenBeta locations with hierarchy, discipline totals and an exact source page. Sections keep a page but have no map point. OSM-only rows ship with their badge. |
| Via ferrata routes | 2,061 | Protected climbing lines with fixed cables, ladders or rungs, from OpenStreetMap and the SAT Trentino register. |
| Alpine objectives | 463 | A mountain or wall with at least one documented ascent. |
| Peaks | 62 verified activities | A named summit plus an exact summit page that confirms the objective. |
| Summit pages | 6,314 | Verified, source-only and identity-only summit records. Every one has a page and a source. |
| Mountain ranges | 5 | Derived browse groupings from the published peaks; not independent boundaries. |

Records rejected by the source gate or the doability gate stay in the audit
trail for reproducibility. They do not appear in search, detail routes, map
layers or any count surface. The exact sources, licences, verification rules and
known gaps are in [docs/data-provenance.md](docs/data-provenance.md).

The activity catalogue (mountains and trails, caving, water, cycling, snow and
ice, air sports), the cave catalogue and the trail lines are no longer part of
this repository. That data is old and will be replaced later; it is preserved,
unchanged, on the branch `backup/activity-data-2026-12-10`. Their old URLs
(`/caves`, `/activities`, `/trails`) now land on the climbing places.

The globe groups places by one rule at every zoom. Every summit, crag, ferrata
route and alpine objective is one clustered source, so a numbered group counts
all the places under its circle and shows a pie of the categories inside it;
everywhere else a place is its own dot. Summit labels appear as the camera
closes. Detail pages link to Wikipedia, Mountain Project and Recreation.gov (for
U.S. records) where applicable.

## Verification

A record ships only after the gate finds a live, exact source for it. The
predicate matches the record type:

- **Climbing rows** need their own exact Mountain Project/OpenBeta area page or a
  verified exact Wikipedia article with access information.
- **Via ferrata routes** need the OSM element plus the SAT register or a second
  corroborating record.
- **Alpine objectives** need a documented first ascent and a source page.
- **Peaks** need an exact summit page whose title matches the peak and confirms
  the objective.

The gate accepts government and land-manager pages, exact Recreation.gov
listings, exact specialist records and exact operator/destination sites.
Wikipedia, Wikidata, OpenStreetMap, search URLs and client-rendered shells are
identity evidence only; they never verify doability.

`public/data/verification.json` is the gate manifest. A missing or unreadable
manifest yields no records, not a fallback to the source catalogue.

Check the catalogue with:

```bash
npm run check:data-fresh     # a built tree is not older than its raw data
npm run validate:climbing
npm run validate:ferrata
npm run validate:alpine
npm run check                # every CI step, in order
```

## What ships

- **Explore** — globe, Discover search, location-aware nearby suggestions, and
  separate Climbing and Summits layers with select-all and unselect-all controls.
- **Places** — climbing areas with style, evidence, country and hierarchy
  filters, and the summit catalogue with activity and range filters.
- **Place pages** — identity, location, source evidence, confidence, access
  caveat and outbound planning links. OpenStreetMap stays an audit source, never
  the destination link.
- **Saved lists** — passkey account, private collections of places and
  objectives, and account deletion.
- **Moderation** — CC0 community place submissions and a private candidate
  queue. Candidates never become public without a moderator approval and a
  separate publish action.

## Product rules

- For a destination page, a raw map feature is not enough: identity, a usable
  coordinate, an activity claim and a named source are required.
- No lodges, rental desks, car parks, tour products, shops or unnamed features.
- Unknown fields stay unknown; no invented access, grade, elevation or
  description.
- A place with no source-stated photograph shows no photograph. Category-tab
  photography is editorial and never a place fallback.
- Automated collection may stage discovery candidates; only a human publishes a
  community place.
- Counts are allowed to be incomplete, but they must be honest about what they
  count and what they do not.

## Quick start

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3001 --strictPort
npm test
npm run build
```

Node 20+ is required. Vite serves the SPA; MapLibre loads the blue-hour
OpenFreeMap style and Mapzen terrarium terrain. Local Vite has no D1 binding, so
test accounts on the Sites preview.

## Documentation

- [POI-GUIDELINES.md](POI-GUIDELINES.md) — the admission test: what makes the
  cut, what is a legal/access rejection, and how aliases and nearby features are
  grouped without destroying distinct places.
- [PAGE-GUIDELINES.md](PAGE-GUIDELINES.md) — the required page anatomy: image,
  activity/location facts, human-written area copy, actions and a compact source
  footer.
- [DATA.md](DATA.md) — which data tree holds what, and the rule that generated
  trees are never edited by hand.
- [docs/data-provenance.md](docs/data-provenance.md) — every dataset, source,
  licence, field, verification rule, count, refresh cadence and known
  reliability question.
- [PRODUCT.md](PRODUCT.md) — mission, place model, surfaces and the ordered
  roadmap.
- [OPERATIONS.md](OPERATIONS.md) — local setup, deployment, accounts and D1, the
  checks, manual refresh runbooks and recovery.

## Deployment

- **Preview (canonical):** `https://terrane-record-qvlmth-preview.freebuff.site`
  — Sites Worker, D1 and passkey API.
- **Production:** `https://terrane-record-qvlmth.freebuff.site` — not published;
  starts with an empty D1 database.
- **Vercel mirror:** `https://terrane-r2d2.vercel.app` — static SPA only; no
  `/api/*` backend, so accounts do not work there.

See [OPERATIONS.md](OPERATIONS.md) before deploying or changing data.

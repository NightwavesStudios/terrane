# Terrane

A quiet way into climbing and outdoor places: a blue-hour globe, sourced
climbing areas, public-access caves, summit objectives and activity places, with
private saved lists for planning what comes next.

Terrane is a discovery product, not a route guidebook, a personal logbook or a
generic outdoor POI directory. Every source-admitted record carries an exact
outbound source page and an evidence tier; a bare dataset id is never accepted
as a citation. The climbing layer also keeps a labelled source-only
directory tier, never counted as verified. Uncertainty is labelled; failed
records are quarantined rather than padded into the catalogue.

## Current catalogue

The source catalogue admits **88,121 records** from **160,016 source records**,
including **682 derived mountain ranges**. The app renders every map location:
**87,439 records** — 51,534 climbing areas, 29,089 activity places, 502 caves and
6,314 summits. Of those, **8,049** (5,170 activity places, 2,783 climbing areas,
33 caves and 63 summits) have passed the live exact doability check and are
labelled verified. The other **79,390** are rendered with their source evidence
and are never called doability-verified; their reasons are in
`data/poi-doability-report.md`. The 682 ranges are browse labels, not extra
destinations, so they are excluded from the map total.

| Layer | Source-admitted | What it is |
|---|---:|---|
| Climbing areas | 51,534 | OpenBeta locations with hierarchy, discipline totals and an exact source page on every row: 38,573 Mountain Project area ids, 12,961 exact OpenBeta area pages and 626 verified Wikipedia articles. **2,783 have a live exact doability source** and 626 have an independent Wikipedia identity (466 with recorded climbs and 160 verified containers); 47,330 with recorded climb evidence, 180 hierarchy containers and 4,024 source-only. 1,093 quarantined, including 38 duplicate identities suppressed so each named point appears once. |
| Caves | 502 systems / 554 entrances | Public-access cave records across 57 countries, built from OpenStreetMap entrances and Wikidata show-cave evidence; 39 are show caves, 459 other public-access caves and 4 guided caving records, each in one primary caving discipline. Caving places are this same set, not a second copy. |
| Summits | 6,314 | 23 publisher peak lists plus a 4,853-record Wikidata summit index; 682 derived mountain ranges. **63 pass the live exact doability check and are labelled verified; 6,251 are rendered as source-only records.** 14 UIAA sub-summits whose publisher list gives no coordinate stay out of the shipped catalogue and are counted as rejected in the publish report. |
| Mountain ranges | 682 | Derived browse groupings from sourced summits; not independent boundaries. |
| Activity places | 29,089 | 46 disciplines across the eight map categories (44 populated); 34 recorded activity IDs in 141 countries. 1,132 hand-reviewed and 27,957 generated records; evidence labels are 862 independent-source and 28,227 source-tagged (OpenStreetMap) places; 47 have human-written area summaries. Bikepacking is 23 routes already named as bikepacking; caving splits the cave layer into 39 show caves, 459 other public-access caves and 4 guided caving records. |
| Trail lines | 1,407 | Clickable OpenStreetMap geometry for published hiking, trail-running, mountain-biking and snow places, including the Appalachian Trail as one 14-state route. A line is not another POI record. |
| Route objectives | 12 | One editorial Tensleep Canyon list from a USFS inventory. |

Records rejected by the deterministic source gate are quarantined with a reason;
they are kept for reproducibility and do not appear in search, category bundles
or direct routes. Records admitted there are rendered from their source evidence;
the live exact doability result is a separate verified badge, not a visibility
gate. The exact counts, sources, licences, verification rules and known gaps are
in [DATA.md](DATA.md).

Trail lines are a separate geometry layer, not another place count: a capped
subset of hiking, trail-running, mountain-biking and snow places carries a
clickable OpenStreetMap line, including the Appalachian Trail as one 14-state
route. The four Adventure Projects trail sites and Mountain Project are outbound
planning searches; their Data API is deprecated and every endpoint is
credential-gated. No key is present in this build, so no record is copied from
them. A live access probe and a keyed collector are committed; they refuse to
substitute another dataset or to label a source-only record as verified.

The globe discloses one hierarchy as the camera closes: one combined cluster
of summits, crags, caves and activity places at world scale; the eight broad
action categories for the next two zoom steps at regional scale; then
individual points and labels at detail scale. Detail pages link to Wikipedia,
Mountain Project and Recreation.gov (for U.S. records) where applicable, in
addition to the matching Adventure Projects search.

## Doability verification

A POI is labelled **verified** only after the weekly verifier finds a live,
exact source for it. Source-admitted POIs remain visible with their evidence
label. Run the whole catalogue check with:

```bash
npm run verify:doability
```

The source registry accepts government/land-manager pages, exact
Recreation.gov listings, exact Adventure Projects area/trail pages, exact
specialist records and exact operator/destination websites. Wikipedia,
Wikidata, OpenStreetMap, search URLs and client-rendered map shells are
identity evidence only; they never verify doability. Adventure Projects pages
are checked as outbound links only and are never scraped. The five Data API
endpoints return `403 Invalid Key` without a key; the committed probe records
the exact responses, and the collector remains inert until a key is supplied.

The run writes `data/poi-doability-verdicts.json` (one verdict, source URL and
timestamp per record), `data/poi-doability-report.json`/`.md` (totals, by
discipline, failure reasons), and `public/data/verification.json` (the verified
badge manifest). Activity, climbing, cave and summit map points, Discover
search, category lists and direct routes render every source-admitted record;
the manifest only controls the verified label and count. An unverified record is
shown as source-only, never as doable-verified. Publisher-list records remain as
publisher metadata, not as places: they list every source member, with the
verified badge where it applies.

Accepted URL checks are cached for seven days. A second run reuses those
verdicts instead of refetching; `--force` rechecks everything. The weekly
collect/curate job is:

```bash
npm run curate:weekly
```

It harvests review-only activity candidates and then runs the incremental
doability check. Search, metadata and source-check responses are cached, so an
immediate rerun makes 0 network phases. The run never publishes a candidate.
`npm run verify:doability-exposure` prints the raw-versus-manifest counts and
samples of source-only records with their failure reasons.

The 7 December 2026 run evaluated **88,532** records and verified **8,049**:
**5,170** activity places, **2,783** climbing areas, **33** caves and **63**
summits with a live exact page. The remaining **80,483** have a recorded
failure reason, including **6,251** summits (6,052 with no eligible source and
199 whose candidate pages failed the exact-page check: wrong name, hub or
identity page, search-only, blocked or unreachable). They are rendered from
their source evidence as source-only records; only the 8,049 are labelled
verified. Summit sources must also pass a page-title identity check, so a shared
park or massif page cannot verify a different peak. An immediate rerun reused
**10,054** cached checks with **0** live requests.

## Publishing and validating the dataset

`npm run publish:pois` regenerates and validates the shipped payloads end to end:

1. apply the climbing admission and cave access audits to the committed source
   snapshots;
2. rebuild the eight activity bundles and the catalogue-wide verdicts;
3. validate every client record and write `data/poi-publish-report.json`.

The run is offline, deterministic and has no manual JSON step. It fails with a
non-zero exit and the offending ids if any shipped record has no id or name, an
unknown activity type, a missing or out-of-range coordinate, a duplicate
identity, or no resolvable source citation. A record that cannot be placed is
not shipped: the 14 UIAA sub-summits whose publisher list gives no coordinate
stay out of the peak catalogue and are counted as rejected. Three OpenBeta
hierarchy containers have no coordinate of their own; they are browse nodes
with published children and are counted separately rather than presented as
destinations.

`data/poi-publish-report.json` is machine-readable. It records, for each source,
`fetched`, `accepted`, `rejected` and the rejection reasons, alongside the
citation counts, the excluded records and every validation failure. Those counts
are yields, not targets: a source that cannot supply a citable record keeps its
rejected count. Every shipped record cites an exact page. Of the 51,534 climbing
rows, 38,573 have a Mountain Project area id, 12,961 have an exact OpenBeta area
page and 626 have a verified Wikipedia article; 12,680 rely on the OpenBeta page
as their citation. A row with no exact page is quarantined, not shipped under a
bare dataset id.

The weekly job runs collection, the live doability check, then this publish
step:

```bash
npm run curate:weekly      # collect + live doability + publish validation
npm run publish:pois       # regenerate and validate only
npm run validate:published # validate the current payloads only
```

Schedule `curate:weekly` once a week from your scheduler or run it by hand. The
collection step stages review material only; it never admits a candidate by
itself. Counts move only when a source yields a record that passes the same
validator the app relies on.

## What ships

- **Explore** — globe, Discover search, location-aware nearby suggestions, and
  separate climbing, cave and summit layers with select-all and unselect-all
  controls.
- **Places** — climbing areas, caves, summits and the eight map categories:
  Climbing, Mountains & Trails, Caving, Paddling, Water, Cycling & Riding,
  Snow & Ice and Air.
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
  coordinate, an activity claim and a named source are required. Source-only
  climbing rows and unplaced records are labelled exceptions.
- No lodges, rental desks, car parks, tour products, shops or unnamed features.
- Unknown fields stay unknown; no invented access, grade, elevation or
  description.
- A place with no source-stated photograph shows no photograph. Category-tab
  photography is editorial and never a place fallback.
- Automated collection may stage discovery candidates; only a human publishes a
  community place. Generated catalogue rows are admitted by the documented
  source gate and carry their evidence tier.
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

- [POI-GUIDELINES.md](POI-GUIDELINES.md) — the definitive admission test: what
  makes the cut, what is a legal/access rejection, and how aliases and nearby
  features are grouped without destroying distinct places.
- [PAGE-GUIDELINES.md](PAGE-GUIDELINES.md) — the required page anatomy: image,
  activity/location facts, human-written area copy, actions and a compact
  source footer, with no provenance/access tabs.
- [DATA.md](DATA.md) — every dataset, source, licence, field, verification rule,
  count, refresh cadence and known reliability question.
- [PRODUCT.md](PRODUCT.md) — mission, place/objective/activity model, surfaces,
  candidate pipeline, experiences and the ordered roadmap.
- [OPERATIONS.md](OPERATIONS.md) — local setup, deployment, accounts and D1,
  the four workflows, manual refresh runbooks, quality gates and recovery.

## Deployment

- **Preview (canonical):** `https://terrane-record-qvlmth-preview.freebuff.site`
  — Sites Worker, D1 and passkey API.
- **Production:** `https://terrane-record-qvlmth.freebuff.site` — not published;
  starts with an empty D1 database.
- **Vercel mirror:** `https://terrane-r2d2.vercel.app` — static SPA only; no
  `/api/*` backend, so accounts do not work there.

See [OPERATIONS.md](OPERATIONS.md) before deploying or changing data.

# Terrane

A quiet way into climbing and outdoor places: a blue-hour globe, sourced
climbing areas, public-access caves, summit objectives and activity places, with
private saved lists for planning what comes next.

Terrane is a discovery product, not a route guidebook, a personal logbook or a
generic outdoor POI directory. Every doability-visible record is source-linked
and carries an evidence tier. The climbing layer also keeps a labelled
source-only directory tier, never counted as verified. Uncertainty is labelled;
failed records are quarantined rather than padded into the catalogue.

## Current catalogue

The source catalogue admits **88,135 records** from **160,016 source records**.
The app renders only the doability-verified subset: **8,049 records** — 5,170
activity places, 2,783 climbing areas, 33 caves and 63 summits. The 6,265
unverified summits and all other unverified records stay out of the map, search,
publisher-list rows and detail routes; their reasons are in
`data/poi-doability-report.md`.

| Layer | Source-admitted | What it is |
|---|---:|---|
| Climbing areas | 51,534 | OpenBeta locations with hierarchy, discipline totals and Mountain Project links where available; 626 independently verified (466 with recorded climbs and 160 verified containers), 47,330 with recorded climb evidence, 180 hierarchy containers and 4,024 source-only. 1,093 quarantined, including 38 duplicate identities suppressed so each named point appears once. |
| Caves | 502 systems / 554 entrances | Public-access cave records across 57 countries, built from OpenStreetMap entrances and Wikidata show-cave evidence; 39 are show caves, 459 other public-access caves and 4 guided caving records, each in one primary caving discipline. Caving places are this same set, not a second copy. |
| Summits | 6,328 | 23 publisher peak lists plus a 4,853-record Wikidata summit index; 682 derived mountain ranges. **63 pass the live exact doability gate; 6,265 are identity-only and not rendered as doable places.** |
| Mountain ranges | 682 | Derived browse groupings from sourced summits; not independent boundaries. |
| Activity places | 29,089 | 46 disciplines across the eight map categories (44 populated); 34 recorded activity IDs in 141 countries. 1,132 hand-reviewed and 27,957 generated records; evidence labels are 862 independent-source and 28,227 source-tagged (OpenStreetMap) places; 47 have human-written area summaries. Bikepacking is 23 routes already named as bikepacking; caving splits the cave layer into 39 show caves, 459 other public-access caves and 4 guided caving records. |
| Trail lines | 1,407 | Clickable OpenStreetMap geometry for published hiking, trail-running, mountain-biking and snow places, including the Appalachian Trail as one 14-state route. A line is not another POI record. |
| Route objectives | 12 | One editorial Tensleep Canyon list from a USFS inventory. |

Records rejected by the deterministic source gate are quarantined with a reason;
they are kept for reproducibility and do not appear in search, category bundles
or direct routes. Records admitted there still need a live exact doability
source before the client can render them. The exact counts, sources, licences,
verification rules and known gaps are in [DATA.md](DATA.md).

Trail lines are a separate geometry layer, not another place count: a capped
subset of hiking, trail-running, mountain-biking and snow places carries a
clickable OpenStreetMap line, including the Appalachian Trail as one 14-state
route. The four Adventure Projects sites are outbound planning searches only;
their API is closed and their terms prohibit crawling, so no record is copied
from them.

The globe discloses one hierarchy as the camera closes: one combined cluster
of summits, crags, caves and activity places at world scale; the eight broad
action categories at regional scale; discipline clusters at local scale; then
individual points and labels at detail scale. Detail pages link to Wikipedia,
Mountain Project and Recreation.gov (for U.S. records) where applicable, in
addition to the matching Adventure Projects search.

## Doability verification

A POI is shown as a doable activity only after the weekly verifier finds a
live, exact source for it. Run the whole catalogue check with:

```bash
npm run verify:doability
```

The source registry accepts government/land-manager pages, exact
Recreation.gov listings, exact Adventure Projects area/trail pages, exact
specialist records and exact operator/destination websites. Wikipedia,
Wikidata, OpenStreetMap, search URLs and client-rendered map shells are
identity evidence only; they never verify doability. Adventure Projects pages
are checked as outbound links only and are never scraped.

The run writes `data/poi-doability-verdicts.json` (one verdict, source URL and
timestamp per record), `data/poi-doability-report.json`/`.md` (totals, by
discipline, failure reasons), and `public/data/verification.json` (the fail-closed
client gate). Activity, climbing, cave and summit map points, Discover search, category
lists and direct routes load through that gate, so an unverified activity,
climbing, cave or summit record cannot be shown as doable. Publisher-list
records remain as publisher metadata, not as places: they list only verified
members, and an empty list says `All 0 peaks` with a non-doable note and no
member links.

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
samples of hidden records with their failure reasons.

The 6 December 2026 live run evaluated **88,546** records and verified **8,049**:
**5,170** activity places, **2,783** climbing areas, **33** caves and **63**
summits with a live exact page. The remaining **80,497** have a recorded
failure reason, including **6,265** summits (6,052 with no eligible source and
213 whose candidate pages failed the exact-page check: wrong name, hub or
identity page, search-only, blocked or unreachable). Every unverified record is
absent from the client manifest. Summit sources must also pass a page-title
identity check, so a shared park or massif page cannot verify a different peak.
An immediate rerun reused **10,054** cached checks with **0** live requests.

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

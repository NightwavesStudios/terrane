# Terrane

A quiet way into climbing and outdoor places: a blue-hour globe, sourced
climbing areas, public-access caves, summit objectives and activity places, with
private saved lists for planning what comes next.

Terrane is a discovery product, not a route guidebook, a personal logbook or a
generic outdoor POI directory. Every published record is source-linked and
carries an evidence tier. The climbing layer also keeps a labelled source-only
directory tier, never counted as verified. Uncertainty is labelled; failed
records are quarantined rather than padded into the catalogue.

## Current catalogue

**88,135 published records** from **160,016 source records**.

| Layer | Published | What it is |
|---|---:|---|
| Climbing areas | 51,534 | OpenBeta locations with hierarchy, discipline totals and Mountain Project links where available; 626 independently verified (466 with recorded climbs and 160 verified containers), 47,330 with recorded climb evidence, 180 hierarchy containers and 4,024 source-only. 1,093 quarantined, including 38 duplicate identities suppressed so each named point appears once. |
| Caves | 502 systems / 554 entrances | Public-access cave records across 57 countries, built from OpenStreetMap entrances and Wikidata show-cave evidence; 39 are show caves, 459 other public-access caves and 4 guided caving records, each in one primary caving discipline. Caving places are this same set, not a second copy. |
| Summits | 6,328 | 23 publisher peak lists plus a 4,853-record Wikidata summit index; 682 derived mountain ranges. |
| Mountain ranges | 682 | Derived browse groupings from sourced summits; not independent boundaries. |
| Activity places | 29,089 | 46 disciplines across the eight map categories (44 populated); 34 recorded activity IDs in 141 countries. 1,132 hand-reviewed and 27,957 generated records; evidence labels are 862 independent-source and 28,227 source-tagged (OpenStreetMap) places; 47 have human-written area summaries. Bikepacking is 23 routes already named as bikepacking; caving splits the cave layer into 39 show caves, 459 other public-access caves and 4 guided caving records. |
| Route objectives | 12 | One editorial Tensleep Canyon list from a USFS inventory. |

The remaining source records are quarantined with a reason; they are kept for
reproducibility and do not appear in search, category bundles or direct routes.
The exact counts, sources, licences, verification rules and known gaps are in
[DATA.md](DATA.md).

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

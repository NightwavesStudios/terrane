# Activity places

Status: **verified expansion shipped 5 December 2026**. The catalogue has a
fourth public record kind beside climbing areas, caves and summits: **1,142
source-verified activity places across 10 activities in 73 countries**. This is
a curated, verified destination set, not a claim to list every trail, river,
break or via ferrata on earth.

The data is in `data/activity-places.json`; the typed loader is
`src/data/activityPlaces.ts`. The Places surface adds an **Activities** tab at
`/activities`; each record has a page at `/activities/:slug`.

## Activities and groups

| Group | Activity | What the record is |
|---|---|---|
| Water | Kayaking | A sheltered-water, coastal or river paddling destination |
| Water | Whitewater | A named river run with moving or graded whitewater |
| Water | Tubing | A seasonal public river-tubing stretch |
| Water | Surfing | A named surf break or surf reserve |
| Trail | Hiking | A day walk, summit trail or long-distance walking route |
| Trail | Backpacking | A multi-day route or wilderness area for overnight travel |
| Trail | Snowshoeing | A winter walking route or snow-covered trail destination |
| Wheels | Mountain biking | A trail system or backcountry ride for mountain bikes |
| Wheels | Cycling | A signed rail trail or long-distance cycle route |
| Vertical | Via ferrata | A protected climbing route with fixed cables and ladders |

Via ferratas sit in the **Vertical** group but are climbing-adjacent; the
existing climbing areas remain a separate source and tab. A long trail can be
both hiking and backpacking; a river can be both kayaking and whitewater. One
place stays one record, with multiple activity tags. The first activity is the
primary label on the detail page; every tag is a filter.

## Current counts

`npm run audit:activities` reports:

| Fact | Count |
|---|---:|
| Curated places | 1,142 |
| Countries | 73 |
| Activities | 10 |
| Activity memberships | 1,169 |
| Kayaking | 141 |
| Whitewater | 98 |
| Tubing | 48 |
| Surfing | 59 |
| Hiking | 293 |
| Backpacking | 60 |
| Snowshoeing | 71 |
| Mountain biking | 92 |
| Cycling | 165 |
| Via ferrata | 142 |
| Reference records (Wikipedia / Wikidata) | 869 |
| Official-page records | 2 |
| OpenStreetMap records | 271 |

The membership total is larger than the place count because 27 records carry
more than one activity. Primary tags sum to 1,142: kayaking 134, whitewater 98,
tubing 48, surfing 59, hiking 276, backpacking 57, snowshoeing 71, mountain
biking 92, cycling 165 and via ferrata 142.

## What “verified” means here

Every published record has a **primary source** that was re-fetched in the same
audit run:

- Wikipedia and Wikidata records are fetched in batches through the English
  Wikipedia revisions API. The page must exist and its text must mention the
  primary activity. The page title is removed before the keyword check so a
  mountain called “Snowshoe Peak” cannot pass merely because its name contains
  the activity word.
- OpenStreetMap records are fetched in batches from the OSM element API. The
  element must still exist, carry the expected activity tag (`highway=via_ferrata`,
  `route=mtb`, `route=hiking` or `route=bicycle`) and carry a name matching the
  record.
- The two official pages are fetched over HTTP and must return a successful
  response and mention the activity.

Secondary sources are also checked for resolution, but the activity claim is
tied to the primary source. The audit is online by default and fails the run if a
source is missing, unresolvable, activity-mismatched or name-mismatched. It is
not a static JSON check.

The seed expansion was collected from Wikipedia search, Wikidata long-distance
trail and cycle-route classes, and OpenStreetMap route relations. Candidates
that failed source resolution, activity matching or the quality filters were
dropped rather than published. The audit does not prove access, current
conditions, permits, water levels, snow cover or route difficulty.

## Curation rules

Every published activity place must have:

1. a real public destination identity, not a lodging, restaurant, rental desk,
   parking area, visitor centre, campground, tour product or other facility;
2. at least one named activity from the ten-activity vocabulary;
3. a country, source-published region and a non-zero destination coordinate;
4. at least one public source with a licence and a checked date;
5. an access and conditions caveat telling the reader to confirm the current
   rules with the managing agency or a current guide;
6. no closure/private/no-access wording in the name.

The automated quality filters also remove water parks, theme parks, amusement
rides, huts and other facilities that can otherwise match an activity keyword in
passing. The structural audit checks duplicate slugs, duplicate names within the
same country, unknown activity ids, 0,0 coordinates, empty summaries and source
fields, facility/tour names and per-activity coverage. It then runs the network
source check. It is a curation and source check, not a legal-access or field
check.

```bash
npm run audit:activities
```

## Sources

The 869 reference records use English Wikipedia articles under CC BY-SA 4.0
(859 unique articles because some places share a source). The 271 OpenStreetMap
records use the named OSM element under ODbL 1.0. Two records retain official
pages: Finale Outdoor Region under its own site terms and Loire à Vélo under its
own site terms. Every record also has a source-visible access caveat and a
checked date of 5 December 2026.

Coordinates locate the destination; they are not a surveyed trailhead, put-in,
route line or boundary.

The layer is **identity and discovery evidence**, not a booking, a guided-tour
product, a route guide, a condition report or a legal-access audit. Permits,
closures, land rules, water levels and snow can change after the checked date.
Unknown access is not permission.

## Verification corrections

The old 50-record launch set was checked against this stricter source standard.
Fifteen records were removed because their cited page did not actually mention
the primary activity, their official page no longer exposed the activity claim,
or their OSM element did not carry the expected tag:

Allagash Wilderness Waterway, Kenai Fjords National Park, Milford Sound /
Piopiotahi, Stockholm Archipelago, Apple River (Illinois), Snoqualmie River,
Tour du Mont Blanc, Mount Jo, Whole Enchilada, Kingdom Trails, McKenzie River
Trail, Whakarewarewa Forest, Danube Cycle Path, Via Ferrata delle Trincee and
Via Ferrata degli Alleghesi.

They were dropped rather than carried forward on assumption. Equivalent
destinations that did pass the check were added from the wider set where
available.

## Adding a place

Edit `data/activity-places.json`:

```json
{
  "slug": "lower-gauley-river",
  "name": "Lower Gauley River",
  "activities": ["whitewater", "kayaking"],
  "country": "United States",
  "region": "West Virginia",
  "lat": 38.08,
  "lon": -81.08,
  "summary": "One factual sentence about the place, not route beta.",
  "access": "What to check before travelling; never a promise of access.",
  "checkedAt": "2026-12-05",
  "sources": [
    {
      "label": "Wikipedia",
      "url": "https://en.wikipedia.org/wiki/Example",
      "license": "CC BY-SA 4.0",
      "kind": "reference"
    }
  ]
}
```

Then run `npm run audit:activities`, `npm test`, `npx tsc -b` and
`npm run build`. A place with an uncertain identity, a missing source, an
activity the source does not mention or a facility/tour name is rejected rather
than guessed.

## Weekly candidate curation

Run the read-only candidate walk by hand with:

```bash
npm run curate:activities
```

It searches Wikipedia for new candidates across all ten activities, keeps one
normalized candidate per activity and page, skips pages already used by the
curated file, and rejects settlements, lists, facilities, venues, pages without
a usable coordinate and anything whose source does not pass the same live check
as the audit. It never writes `data/activity-places.json`; an accepted candidate
is a review item, not a published record. Add its country, region and access
notes, then run `npm run audit:activities` before merging it by hand.

The machine-readable report is `artifacts/activity-curation-report.json` (ignored
by Git). It contains the per-activity harvest, accepted and rejected counts, every
accepted candidate, and every rejected candidate with its stage and reason. A
non-zero exit means harvesting or the live source service failed; fix the source
or drop the candidate, never relax the check.

`.github/workflows/activity-curation.yml` runs the command every Monday at 05:07
UTC and on manual dispatch. It uploads the report as the `activity-curation-report`
artifact and opens or updates an “Activity curation failed” issue when the job
fails. It does not commit candidates.

`npm run audit:activities` remains the repeatable published-set check. It
re-fetches the sources, checks the activity keywords and tags, reports counts per
activity and fails on any unresolved or mismatched source. Source pages can
change; a record that fails a later run must be repaired or removed, not silently
retained. The collection scripts are intentionally outside the published build;
the audit is the gate that keeps the published JSON honest.

## Limits and next steps

- This is a curated verified set, not a complete world inventory. It does not
  cover every activity place, and the activity counts are not a global inventory.
- Each record is one identity. A trail system and its trailhead, a river and its
  put-in, or a surf break and its car park remain separate identities when they
  are published.
- No user photo, operator, price, booking, live condition or safety rating is
  part of the layer.
- A future import must pass the same source evaluation first: licence, coverage,
  identity quality, coordinate quality, update cadence and whether the source
  describes a destination rather than only an object or a keyword.
- The next useful expansion is a reviewed regional batch per activity, not a
  worldwide dump. Each batch should keep the same source, coordinate and access
  fields and run through the online audit.
- The 1,142 total is large enough to exercise search, activity filters, country
  filters, pagination and detail pages at the intended scale; it is still a
  starting point for curated **experiences**, not the finished product.

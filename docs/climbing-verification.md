# Climbing verification

Status: **shipped 5 December 2026**. This is the evidence and admission pass
over the 52,627-record OpenBeta climbing catalogue. It publishes a source record
only when it is a real, self-guided-doable climbing area with no known closure,
private-land prohibition or explicit no-access rule, and is not a facility or
tour product. It marks what is independently verified, what has recorded-climb
evidence, and what is source-only. No route, grade, access or condition claim is
made.

## What the catalogue now says

| Fact | Count |
|---|---:|
| Source records checked | 52,627 |
| Published after admission | 51,580 |
| Quarantined: synthetic source row without directory or activity evidence | 884 |
| Blocked by admission: known closure/private/no-access | 119 |
| Blocked by admission: facility or tour product | 23 |
| Blocked by admission: editorial test/placeholder | 21 |
| Independently verified by English Wikipedia/Wikidata | 628 |
| With a recorded climb under the area or a descendant | 47,366 |
| Source-only: directory-linked or active container, no recorded climb on the row | 4,032 |
| Containers: activity only through a recorded or verified child | 182 |
| Activity-unresolved, quarantined without directory or child evidence | 884 |
| Countries | 31 |
| Mapped / whole-degree / 0,0 coordinates | 51,355 / 222 / 3 |
| Records with a credited Commons photograph | 480 |

The labels overlap where they describe different questions. A verified record
may also have a recorded climb; `47,366 recorded` includes those. The evidence
filter uses **Verified**, **Recorded climbs** and **Source only**. Of the 182
containers, 162 are verified and 20 are code-1 rows with activity only through a
sub-area; those 20 say so on their page. The audit quarantines 1,047 records:
884 synthetic source rows with no numeric directory id, recorded climb or active
child; 119 with a known closure/private/no-access rule (68 named directly, 51
blocked because an ancestor is closed); 23 facility or tour-product records (18
facility leaves and 5 empty facility containers); and 21 editorial
test/placeholder rows. All 1,047 stay in the source shards with audit code 0 and
have no public page.

## What "verified" means

A record passes only when all of these hold:

1. The OpenBeta record has a mapped coordinate. Whole-degree source defaults and
   0,0 are never checked.
2. The cleaned record name is the exact English Wikipedia article title
   (redirects are followed, but no fuzzy or partial matching is used).
3. The article's Wikidata item has a coordinate within 2 km of the OpenBeta
   point.
4. The item is not a settlement or administrative area: city, town, village,
   municipality, county, state or country.
5. The article is categorised as a climbing area, crag, bouldering area or
   mountaineering subject, **or** as a climbable landform: rock formation, cliff,
   mountain, massif, summit, valley, gorge, canyon, peak, landform, ridge,
   escarpment, headland, quarry, volcanic plug, butte, mesa, spire, dome, tor,
   boulder or crag.

That is identity evidence. It is not evidence of access, permission, route
quality, conditions or safety. The article and checked date are shown on the
record.

Admission does not require a recorded climb, a guide, an operator, a fee or a
booking. A self-guided crag is the normal case; source-only is a data gap, not a
judgement that the place is closed or unclimbable. Verification also does not
establish legal access, land permission or current closure; unknown access is
not permission.

A same-named town, lake, waterfall, road, building, university, park, island or
dam does not pass. This was the main failure mode of the earlier photo match:
a climbing record named after a town could inherit the town's photograph.

## Why source-only records stay published

The source is OpenBeta's climbing index, not a general map dump. A record with a
stable key, a name and a place in the hierarchy is already a climbing-area
record. OpenBeta's climb aggregates are uneven between countries: suppressing
records without a climb total removed entire countries (Norway, Austria, Hong
Kong, Sweden and others) even though their crags are real. That would have
turned a data-completeness gap into a false claim that those countries have no
climbing.

So the audit does not delete a directory-linked crag because a total is missing.
It says **Source only** and leaves the record searchable and page-addressable.
The 163 admission-blocked rows are withheld for a different reason: a known
closure, private-land or no-access rule, or a facility/tour product. A further
884 synthetic OpenBeta UUID leaves have no numeric directory id, no recorded
climb and no active child, so there is no evidence that they are doable
climbing places; they are quarantined rather than published as source-only. All
quarantined rows remain in the source shards with audit code 0, not deleted, so
the decision stays auditable. A record whose activity status is unknown but
which has directory or hierarchy evidence (4,032 source-only rows) stays
published and is reported separately rather than silently treated as verified
or quietly deleted. Five empty facility containers were blocked and their
published source-only descendants were reparented to the nearest published
ancestor instead of being deleted.

## Admission audit

`npm run audit:climbing-spots` is the repeatable admission check. It runs over
every source row on every import, prints checked/published/blocked counts and
the reasons, and writes the same decision to the shards, the generated meta and
`data/climbing-audit-report.json`. It is the shared audit used by both
`npm run sync:spots` and the standalone command, so a future OpenBeta refresh
inherits the rule instead of needing a one-off cleanup.

On the 5 December 2026 data it reports:

- **52,627 checked, 51,580 published, 1,047 quarantined.**
- 884 quarantined as synthetic source leaves with no numeric Mountain Project
  id, recorded climb or active child.
- 119 blocked for a known closure, private-land or no-access rule (68 named
  directly, 51 inherited from an ancestor).
- 23 blocked as a facility or tour product: 18 lodging/parking/trailhead/
  campground/resort/rental/guide/picnic leaves and 5 empty facility
  containers. The 5 containers' published source-only children were reparented
  when the containers were first blocked; a re-run reports 0 new reparents
  because those rows are already stable.
- **0 facility/tour and 0 closure/private/no-access rows still published**, and
  0 published rows with a blocked parent.
- 4,032 source-only rows with directory or hierarchy evidence remain
  published source-only and are reported, not treated as verified or deleted.
  12 facility-like names without activity are in this group; 11 access-word
  names need a human source review.
- 119 facility-named containers with recorded or verified activity are retained
  as climbing areas named after a facility, not blocked as the facility.

The classifier is deterministic: it reads the source name and ancestors, not
raw OpenBeta climb totals alone. A name that states a closure or private/no-
access rule blocks the row and its descendants; a facility/tour leaf blocks
unless it has recorded/verified activity or active children. Blocked rows keep
code 0 in the shards. The rule is identity/admission evidence, not a legal-
access audit: unknown access is not permission.

## Snapshot and refresh

`data/climbing-verification.json` is the verified-key snapshot. It keeps:

- the record key, Wikidata QID and exact English Wikipedia article;
- the distance from the OpenBeta point to the Wikidata point;
- the matched category and the rule that accepted it;
- the checked date, the rules and the limits.

The snapshot's counts also carry the same `published`, `recorded`,
`activityContainers` and `sourceOnly` totals the audit writes, so the Data page
can be checked against one file. Current totals are 51,580 published, 628
verified, 47,366 with a recorded climb, 182 activity containers, 4,032
source-only and 163 blocked. `data/climbing-verification-report.json`
records the pass: 52,225 mapped records scanned, 44,667 distinct names, 9,038
exact title hits, 925 candidates within 2 km of a non-settlement item, and 628
accepted by category (71 climbing-area, 557 landform). The verified set is concentrated where English
Wikipedia is dense — 558 United States, 57 Canada, 8 United Kingdom, 4 Spain and
1 New Zealand — which is a source limit, not a claim about where climbing is.

The weekly job is `.github/workflows/sync-climbing-verification.yml`:

```bash
npm run sync:climbing-verification   # recheck the verified set + next batch
npm run audit:climbing-spots         # relabel shards, meta and report
npm test
```

The first full pass is `npm run sync:climbing-verification -- --all`. The
scheduled pass rechecks every current verified record and walks the next 1,500
mapped catalogue keys from a stored cursor, wrapping when it reaches the end.
That covers the catalogue over time without pretending one run reviewed 50,000
records. The script refuses to write a snapshot that would fall below 300
verified records, so a transient Wikimedia failure cannot erase the tier; the
daily OpenBeta sync applies the same floor. The title, entity and category lookups are cached under `artifacts/`
(gitignored) so a run resumes rather than re-querying Wikimedia.

The daily OpenBeta sync (`npm run sync:spots`) reads the same snapshot, applies
the audit in-process, and refuses to write if fewer than 40,000 published or 300
verified records survive. A missing snapshot fails the sync rather than silently
dropping the verified tier.

## Checks

The audit fails on:

- a published row without a name or stable key;
- a published row whose parent is missing or suppressed;
- a verification key that does not resolve to a source row;
- a verified row without an article or a mapped point;
- a duplicate source key;
- a row with recorded or verified activity that was suppressed;
- a facility/tour-product or known closure/private/no-access row that is still
  published.

The test suite also checks the snapshot and shard counts against
`src/data/climbingSpotsMeta.ts`, the admission report, the verified article
titles, the mapped-point rule, the hierarchy and the style counts.

## Limits

- English Wikipedia is not a global gazetteer. 628 verified records is a
  defensible first tier, not a worldwide check.
- A category or coordinate can be wrong; the checked date is visible and the
  weekly pass rechecks the verified set.
- Verification does not say a climb is legal, open, safe or currently
  accessible. It neither requires nor implies a booking, permit or field check;
  unknown access is not permission.
- The bulk OpenBeta layer is not an access audit. Its fields do not carry a
  closure, private-land or permit status, so inclusion is not permission; check
  a known closure with the land manager.
- OpenBeta's discipline totals are aggregates from its own climb records, not a
  complete route count. A blank total is unknown, not "no climbing".
- No Mountain Project page is fetched or copied. Its area id is only an outbound
  link.

## Future activity layers

The same evidence rule is the gate for via ferratas, kayaking, water sports and
any later activity. The 1,132-place source-verified activity layer is now
published (12 activities, 73 countries, checked 5 December 2026); it applies
the same source rule at destination scale and is not a bulk import. A POI must be a real, doable activity
with a stable identity, a usable geometry, a source and an independent check. It
does not have to be bookable, guided, commercial or staffed; a self-guided
route, reach or trail can qualify. Lodging, restaurants, rental desks, car parks
and other facilities are not activities. A known closure, private-land
prohibition or explicit no-access rule disqualifies a candidate; unknown access
is not permission. Candidate sources for further expansion need a licence review
before any import:

| Activity | Candidate source | What it can support | Blocker |
|---|---|---|---|
| Via ferratas | OSM via-ferrata routes, official via-ferrata registries, operator pages | Route identity, geometry, grade where sourced | Tags and coverage are inconsistent; each registry has its own terms |
| Kayaking and canoeing | OSM `sport=kayaking` / `canoe` / whitewater features, national river-trail and paddling-club registers | Put-in/take-out or route identity | A water access point is not a trip; licence and flow/condition claims need a source |
| Water sports | Club, national governing-body and operator registers | Activity identity and location | Mostly proprietary; no live conditions or safety promise |
| Scrambling | Official route lists and land-manager inventories | Named objectives and endpoints | Deferred; not every OSM path is an objective |

The 1,132-place activity layer was assembled from named Wikipedia, OSM and
official sources with automated source verification and explicit quality
filters: each record names its source, has a checked date and an access caveat,
and passes the online `npm run audit:activities` check. Further expansion still needs a source-evaluation
pass, a reviewed regional batch of 25–50 candidates and a page design that says
something useful without inventing access or conditions. The verified climbing
tier and the curated activity layer are possible pools for the first
[experiences](experiences-plan.md), not a generated recommendation feed.

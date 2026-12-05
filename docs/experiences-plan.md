# Hand-curated experiences

Status: **plan only** · 1 December 2026. No experience record, route, component
or generated feed exists. The withdrawn discovery feed is not being restored in
another form.

## What an experience is

An experience is a short, signed editorial itinerary through records that are
already published in the catalogue. It gives a climber a way into a place or a
discipline without inventing a new place, a route description or a ranking.

- One clear point of view, stated in the title and standfirst.
- Three to eight existing catalogue entries, in a deliberate order.
- One or two sentences per entry saying why it belongs.
- A named editor, a reviewed date and a link back to every source record.
- A page of its own, not a card in a generated feed.

Illustrative shapes, not commitments: a first sport week on Kalymnos, three
show caves for a first visit, a Tensleep weekend built from the existing route
list. The 628 independently verified climbing records are the preferred pool
for climbing entries; a source-only record can appear only with its gap stated.
The 18,986 source-verified activity places are a possible pool for hiking, paddling, cycling
and via-ferrata itineraries, but no activity experience is published and none is
generated from the layer. An experience is a starting point, not a guidebook.

## Non-goals

- No new place, objective, route or cave record.
- No generated index, recommendation score, popularity order or "near me" feed.
- No route beta, grades beyond a sourced objective, conditions, access status,
  fees or safety advice.
- No booking requirement, price, availability, guided-tour packaging or
  commercial inventory. An experience is a self-guided starting point; it must
  not imply a guide, reservation or operator.
- No completion tracking or list progress; experiences are not publisher lists.
- No public profiles, comments, ratings or user-submitted experiences.
- No map layer or primary navigation destination in the first version.
- No scraping or copying Mountain Project, guidebook or operator content.

## Relationship to the other collections

| Surface | What it is | Progress | Generated? |
|---|---|---|---|
| Publisher lists | Complete, versioned publisher lists (23 peak, 1 route) | Yes, per list | No; sourced membership |
| Saved lists | Private user wishlists | Personal only | No |
| **Experiences** | **Signed editorial itineraries through existing records** | **No** | **No** |

An experience sits beside the publisher lists, not above them. A publisher list
answers "how much of this list have I done"; an experience answers "where could
I start, and why these places together".

## Data model

The first version is a typed seed module, like the catalogue seeds. There is no
database table, admin UI or API.

```ts
interface ExperienceEntry {
  kind: "peak" | "route" | "spot" | "cave" | "place";
  slug: string;
  /** One or two editorial sentences; never a copied description. */
  note: string;
}

interface ExperienceSeed {
  slug: string;
  title: string;
  standfirst: string;
  /** A broad activity label, not a new taxonomy. */
  discipline: string;
  region: string;
  entries: ExperienceEntry[];
  /** The person accountable for the selection. */
  editor: string;
  reviewedAt: string; // ISO date
  relatedListSlugs?: string[];
}
```

Names, countries, grades and source links are read from the catalogue at render
time. The seed stores only identity and editorial copy, so a renamed or retired
record cannot leave a stale duplicate behind. A build-time test resolves every
slug and fails on a missing, private or duplicated entry.

## Admission rules

Hard rules, enforced by tests where possible:

1. **Published only.** Every entry resolves to a published catalogue record with
   its own page. Candidate and review-queue records are ineligible.
2. **Three to eight entries.** Fewer is a place page; more is a list. No repeats.
3. **One theme and one honest scope.** The title and standfirst name the place or
   activity. "The best crags in the world" is rejected; "A first sport week on
   Kalymnos" is admissible.
4. **Mixed disciplines.** At least one entry is not a summit, so an experience
   cannot become a publisher peak list with different copy.
5. **Grounded notes.** Each note is editorial judgement tied to a sourced fact on
   the record (style, hierarchy, grade, country), not invented history, beta or
   conditions.
6. **Named accountability.** An editor and a reviewed date are required. A
   generated or anonymous selection is not publishable.
7. **No operational promise.** Access, closures, conditions and safety are
   linked to the record's caveat, never asserted by the experience. A known
   closure or private/no-access rule disqualifies an entry; unknown access is
   not permission.
8. **Retire, do not rewrite.** If an entry is removed from the catalogue, the
   experience is retired or re-reviewed; history is not silently edited.
9. **Prefer verified records.** A climbing entry comes from the 628-record
   verified tier when one fits the theme. A source-only record is allowed only
   when the note names its gap (OpenBeta records no climb total) and the
   experience does not depend on a claim the record cannot support. A
   self-guided outing is the default; no entry, note or link may depend on a
   booking, guide, fee or rental to be meaningful. Verified identity is not
   access, conditions or a booking.

Editorial rules, reviewed by a person rather than a test:

- The selection has a reason to exist beyond a search result.
- The order tells a coherent story (approach, progression, or geography).
- The entries are not simply the first page of an existing list.
- The copy is shorter than the place pages it links to.

## Review workflow

```text
draft → reviewed → published → retired
```

1. The editor writes a seed entry and resolves every slug locally.
2. A second reviewer checks the theme, the notes and the source records.
3. Publication is a code change with the reviewed date and editor recorded.
4. A retired experience keeps its URL with a short retirement note, or redirects
   to the index if it has no lasting value. It is never repurposed silently.
5. A quarterly check confirms every entry still resolves and every source date
   is still acceptable; an aging source marks the experience for review.

## Surfaces

**`/experiences`** — a small index grouped by discipline. Each row shows title,
standfirst, region, entry count and "Selected by …". No ranking, no counts of
views, no infinite scroll and no ordering by location.

**`/experiences/:slug`** — the itinerary. Entries appear in authored order with
their note and a link to the peak, place, cave or route list. The page carries:

- the standfirst and editor/reviewed date;
- the entries, with source-backed facts only;
- related publisher lists, where one exists;
- a single caveat line linking to the record's access and source information.

The main navigation is Explore, Places and Saved, with Log added on mobile. The
first links come from peak, area and place pages, with publisher list records and
progress alongside them. Discover integration is a later step and must not turn
into a generated feed.

## Seed pilot

Three experiences, each with three to five entries drawn from records that are
already published:

1. **Sport climbing:** Kalymnos and nearby OpenBeta areas, drawn from the
   published spot records.
2. **Caving:** three show caves drawn from the published cave records, with the
   access caveat kept at the record level.
3. **Sourced routes:** Tensleep Canyon, using the existing verified place and
   selected routes from the twelve-route editorial list.

If a theme cannot meet the hard rules with existing records, it is not
published. The pilot is deliberately three pages, not thirty.

## Implementation order

1. **Schema and fixtures.** Add the seed type, the three pilot seeds and a test
   that resolves every entry, enforces 3–8, rejects duplicates and requires an
   editor and reviewed date.
2. **Index and detail pages.** Add the two routes and components, reusing the
   existing row, header and footnote patterns. No new map, feed or API.
3. **Cross-links.** Link from the place pages of entries and from any related
   publisher list.
4. **Search.** Add experiences to Discover only after the pages exist; results
   are authored matches, not a recommendation engine.
5. **Review tooling.** Only if the set grows beyond what a seed file and a code
   review can maintain.

## Acceptance checks

- Every entry slug resolves to a published record and a working page.
- No experience has fewer than three or more than eight entries, duplicates, or
  a missing editor/reviewed date.
- At least one entry in each experience is not a summit.
- The index and detail pages render signed out and signed in.
- No generated endpoint, popularity count or location-based ordering exists.
- `npm test` and `npm run build` pass after the feature work.

## Decisions still needed

- The public name: "Experiences", "Field notes" or something else.
- Whether a route objective may be an entry before it has its own page (today
  route rows link to the parent place).
- Who owns editorial review and how often it is re-checked.
- Whether the home page gets a single link or a small curated block; the default
  is no home block until the pilot has been reviewed.

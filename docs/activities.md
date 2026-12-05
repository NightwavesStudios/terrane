# Activity places

Status: **shipped 5 December 2026**. The catalogue now has a fourth public
record kind beside climbing areas, caves and summits: **50 curated activity
places across 10 activities and 17 countries**. This is a curated launch layer,
not a claim to list every trail, river, break or via ferrata on earth.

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
primary label on the detail page; every tag is a filter. Each of the ten
activities has five primary records, and shared memberships take the total
above fifty.

## Current counts

`npm run audit:activities` reports:

| Fact | Count |
|---|---:|
| Curated places | 50 |
| Countries | 17 |
| Activities | 10 |
| Activity memberships | 88 |
| Kayaking | 14 |
| Hiking | 30 |
| Backpacking | 9 |
| Whitewater | 5 |
| Tubing | 5 |
| Surfing | 5 |
| Snowshoeing | 5 |
| Mountain biking | 5 |
| Cycling | 5 |
| Via ferrata | 5 |
| Official sources | 6 |
| Reference sources | 40 |
| Map sources | 5 |

The membership total is larger than the place count because records can carry
more than one activity.

## Curation rules

Every published activity place must have:

1. a real public place or route identity, not a lodging, restaurant, rental
   desk, parking area, visitor centre, campground, tour product or other
   facility;
2. at least one named activity from the ten-activity vocabulary;
3. a country, source-published region and a non-zero destination coordinate;
4. at least one public source with a licence and a checked date;
5. an access and conditions caveat telling the reader to confirm the current
   rules with the managing agency or a current guide;
6. no closure/private/no-access wording in the name.

The automated audit checks those fields, duplicate slugs and names, unknown
activity ids, 0,0 coordinates, empty summaries and source fields, and that each
activity has at least four records. It is a curation check, not a legal-access
or field check.

```bash
npm run audit:activities
npm test
```

## Sources

Most records use the exact English Wikipedia article for identity, under
CC BY-SA 4.0 (39 records). The six records with an official page are:

- Whole Enchilada — Bureau of Land Management;
- Kingdom Trails — Kingdom Trails;
- McKenzie River Trail — Willamette National Forest;
- Finale Outdoor Region — Finale Outdoor Region;
- Danube Cycle Path — Danube Cycle Path / Donauradweg;
- Loire à Vélo — Loire à Vélo.

The five via-ferrata records use the named OpenStreetMap way for the feature,
under ODbL 1.0. Coordinates locate the destination; they are not a surveyed
trailhead, put-in, route line or boundary.

The layer is **identity and discovery evidence**, not a booking, a guided-tour
product, a route guide, a condition report or a legal-access audit. Permits,
closures, land rules, water levels and snow can change after the checked date.
Unknown access is not permission.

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

Then run `npm run audit:activities`, `npm test` and `npm run build`. A place with
an uncertain identity, a missing source or a facility/tour name is rejected
rather than guessed.

## Limits and next steps

- This is a hand-curated launch set. It does not cover every activity place, and
  the activity counts are not a global inventory.
- Each record is one identity. A trail system and its trailhead, a river and its
  put-in, or a surf break and its car park remain separate identities when they
  are published.
- No user photo, operator, price, booking, live condition or safety rating is
  part of the layer.
- A future import must pass a source evaluation first: licence, coverage,
  identity quality, coordinate quality, update cadence and whether the source
  describes destinations or only objects. Bulk OSM rows are not published just
  because they exist.
- The next useful expansion is a reviewed regional batch per activity, not a
  worldwide dump. Each batch should keep the same source, coordinate and access
  fields and run through the audit.

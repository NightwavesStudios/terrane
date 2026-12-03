# Global summit index

Status: **published** · 3 December 2026 · 4,853 records

The catalogue used to be only complete publisher lists: 1,475 summits, most of
them British or north-eastern US hills. That is a good record of named lists,
but a poor answer to "what is there to climb here?" almost anywhere else. This
layer adds the mountains an open global source actually indexes, without
turning a source statement into an access or route claim.

## Result

| Stage | Count |
|---|---:|
| SPARQL rows returned (three prominence bands) | 7,979 |
| Unique Wikidata items | 5,670 |
| Records passing qualification | 4,853 |
| Published list identities excluded first | 388 |
| Unlabelled items rejected | 163 |
| Missing country / elevation | 82 / 171 |
| Prominence above elevation | 12 |
| Duplicate physical identities merged | 0 |
| Countries | 146 |
| Recorded ranges | 1,281 |
| Records with a Wikipedia route description | 1,228 |
| Records with a classified ascent | 965 |

The published catalogue is now **6,328 summit objectives**: 1,475 list
objectives plus 4,853 global records. **6,314** have coordinates; the same 14
list peaks are deliberately unmapped. The globe keeps its three prominence
tiers: **1,545** world, **3,800** regional and **969** local.

The 965 classified routes are **370 hike**, **228 scramble** and **367
mountaineering**. The remaining 305 route descriptions are too vague to bucket
("South ridge", "Aerial tramway", "Unknown"), and 3,625 records have no route
field at all. Those stay unclassified.

## Source and query

- **Source:** [Wikidata](https://www.wikidata.org/), CC0 1.0.
- **Endpoint:** Wikidata Query Service, queried 3 December 2026.
- **Selection:** instance of mountain (`P31/P279*` → `Q8502`), a valid `P625`
  coordinate, a recorded prominence (`P2660`) of at least **300 m**, a recorded
  elevation (`P2044`), a country (`P17`) and an English label.
- **Values:** elevation and prominence come from the statements' own units.
  Feet are converted to metres; a value with no usable unit is rejected, not
  assumed. Impossible prominence/elevation pairs are rejected.

Three hundred metres is a deliberate floor. It is a common independence bar and
keeps the layer to real, separable mountains rather than every named bump. It
also excludes low-prominence hills that publisher lists already cover well.
A lower floor would multiply the catalogue without making the map or search
more useful.

The query runs in three disjoint bands — 1,000 m and above, 500–1,000 m, and
300–500 m — because one query over the whole set exceeds WDQS's 60-second
limit. The rows are combined and deduplicated by QID.

## Identity rules

1. **Published list identities win.** A record is excluded when its slug
   already exists, when its name matches an existing peak within 10 km, when
   its base name matches within 5 km, or when any existing peak is within 1 km.
   The 388 exclusions include Everest, Denali, Mont Blanc, Rainier, the Munros
   and the Wainwrights. No existing record is rewritten.
2. **One physical summit, one record.** Records with the same normalized name
   within a 0.02° (roughly 2 km) bucket are merged, keeping the stronger
   prominence/elevation claim.
3. **Stable slugs.** A record keeps the slug written by the previous run. New
   names take the plain slug; a collision takes a country-code suffix, then a
   QID suffix, then a number. A sync never silently renames an existing page.
4. **The source's own values.** Country and range are the source labels. A
   border summit can carry one country. Range names are labels, not surveyed
   boundaries; the range pages already say so.

## Standard route

Every record keeps a link to its Wikidata item. Where Wikidata links an English
Wikipedia article, the sync reads section 0 and extracts the mountain infobox's
`easiest_route` field. That text is cleaned of wiki markup and stored with its
article URL.

`src/lib/ascent.ts` buckets the description:

- **Hike** — hike, walk, track, trail, path, YDS 1–2, class 1–2, trekking.
- **Scramble** — scramble, YDS 3–4, class 3–4, easy rock, rock step.
- **Mountaineering** — glacier, snow, ice, alpine, mixed, crevasse, crampon,
  via ferrata, UIAA, YDS 5, class 5, grade III–VI, expedition, or a bare
  "climb"/"climbing".

Mountaineering is tested before scramble and hike, so a snow hike is an alpine
day; a bare "climb" is tested last, so "scramble, easy climb" stays a scramble.
Anything else is **unclassified**. The classifier never infers from height,
prominence, country or the article title.

This is the **easiest** route the source records. It is not a grade, a route
inventory, a seasonal conditions report or the line a climber chose. The peak
page shows the source's own words beside the bucket and links the article.

## What changed

- `src/data/worldSummits.ts` — generated compact rows and `WORLD_SUMMITS_META`.
- `data/world-summits.json` — the full accepted records with QIDs, source
  links, raw route text and counts, kept for audit.
- `data/world-summits-report.json` — query bands, rejection counts, countries,
  top ranges and limitations.
- `src/data/catalogue.ts` — list peaks first, then the global layer; one
  catalogue, one record per summit, no new publisher list.
- Search, rows, peak pages, range pages and the globe use the merged
  catalogue. A record with no publisher list says "Global summit index" and its
  page offers no list progress.

The publisher lists keep their membership, ranks, versions and progress. The
global layer has **no list progress**: it is a browse and search layer, not an
award. A summit that is both a list objective and a Wikidata item keeps its list
record.

## Limits

- Wikidata is community data, not a survey. Elevation and prominence can be
  unsourced, stale or inconsistent. The unit-aware query removes one class of
  error, not all of them.
- The 300 m floor is not a complete world catalogue. Lower hills, badly tagged
  peaks and most sub-summits are absent.
- Antarctica is excluded: the published model requires a country statement and
  these items do not carry one.
- No access, closure, permit, protected-area, cultural-sensitivity or landowner
  check was made. A Wikidata coordinate is not permission to climb.
- Wikipedia's `easiest_route` is uneven. Most records are blank; those stay
  unknown. A blank field is not evidence that a mountain is easy.
- No route, grade, photo, description or conditions data is copied from
  Mountain Project or Peakbagger. Neither source is scraped.

## Reproduce

```bash
npm run sync:summits
```

The run takes several minutes: three WDQS bands, a 65-second pause between them
to respect the service's rate limit, then English Wikipedia reads at a slow
pace. Wikipedia rate-limits bursts and asks for a retry window; the sync honours
it, caches each batch in `--routes-cache`, and continues from the cache on the
next run. A blank route is cached too, so it is not requested twice. Use
`--skip-wikipedia` to regenerate the layer without route enrichment, or
`--input` with a saved SPARQL response.

The repository keeps the readable data and the generated module. `npm run
build` regenerates the client bundle; no data is fetched at runtime.

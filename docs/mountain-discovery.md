# Global mountain discovery

At the time of this pass the mountain layer had 1,475 published summit
objectives from complete publisher lists. This phase added a **review queue**,
not a second peak catalogue. It asks which additional mountains are significant
enough to investigate, checks that they are not already published under another
identity, and records the evidence and limitations of each suggestion. It
publishes nothing. (The broader global summit index shipped separately on
3 December 2026; see [world-summits.md](world-summits.md).)

## Result

The 30 November 2026 pass queried Wikidata for mountains with a recorded
prominence of at least 1,000 m:

| Stage | Count |
|---|---:|
| SPARQL rows returned | 1,797 |
| Unique Wikidata items after row dedupe | 1,669 |
| Records passing qualification | 1,491 |
| Records after physical-identity dedupe | 1,491 |
| Existing peak identities excluded | 78 |
| Candidates in the review shortlist | 350 |
| Countries represented in the shortlist | 120 |
| Published candidates | **0** |

The shortlist has 280 high-priority, 69 medium-priority and one low-priority
candidate. The highest-ranked examples are Pico Cristóbal Colón (Colombia), Namcha Barwa
(China), Jengish Chokusu (Kyrgyzstan), Terich Mir (Pakistan) and Chimborazo
(Ecuador). These are discovery leads, not verified destination records.

All 350 are `awaiting_review` in `data/mountain-candidates.json`. No candidate
is inserted into production D1, exposed by an API, included in search or drawn
on the globe. The candidate pipeline's publication gate still requires a named
human reviewer to approve and then publish in two separate actions. This phase
did not make either decision.

The generated files are:

- `data/mountain-candidates.json` — candidate inputs, checks, source links and
  review priority. Private working data, not a public endpoint.
- `data/mountain-discovery-report.json` — query, rejection counts, examples and
  limitations.
- `src/lib/mountainDiscovery.ts` — qualification, matching, dedupe and selection
  rules.
- `scripts/discover-mountains.mjs` — reproducible Wikidata query and staging
  writer.

## Source evaluation

| Source | Licence | What it is good for | Why it is not the publication source |
|---|---|---|---|
| [Wikidata](https://www.wikidata.org/) | CC0 1.0 | Stable QIDs, structured coordinates, elevation, prominence and country; a bounded SPARQL query can be reproduced exactly | Community-maintained and uneven. Prominence may be unsourced or stale; units and values conflict; a Wikidata statement is not a survey or access check |
| [GeoNames](https://www.geonames.org/) | CC BY 4.0 | Broad global place coverage, feature class T / code MT, elevation and a daily downloadable dump | No prominence field in the main record; a large dump would need its own matching and attribution pipeline |
| [OpenStreetMap](https://www.openstreetmap.org/) `natural=peak` | ODbL 1.0 | Useful local corroboration and summit geometry | Global coverage is sparse for names, elevation and prominence; importing it wholesale would repeat the problem this phase is meant to avoid |
| English Wikipedia | CC BY-SA 4.0 | Article links as human-readable supporting context for a Wikidata item | It is usually derived from the same item lineage; it is not a second independent source and its text is not copied |
| USGS GNIS | Public domain (US) | Authoritative US names and coordinates for review | US-only; no global answer and no prominence standard for this purpose |
| Peakbagger | Publisher terms | Not used | Its terms and prominence lists are not a licence for bulk reuse; the project does not scrape it |

Wikidata is therefore the **discovery index**: it tells a reviewer where to look.
It is not treated as verification. GeoNames, OSM, GNIS or a publisher page can be
added later as the independent supporting source a candidate needs.

## Qualification rules

A row must have all of the following:

1. An instance of mountain (`P31/P279*` → `Q8502`).
2. A valid WGS84 point from `P625`.
3. A recorded prominence (`P2660`) in metres or feet, converted to metres.
4. At least **1,000 m** of prominence.
5. A recorded elevation (`P2044`) in metres or feet, converted to metres.
6. Elevation above 0 and at most 9,000 m.
7. Prominence no greater than elevation plus a 1 m rounding tolerance.
8. A non-empty English label and a country (`P17`); Antarctica has no country
   statement in this model and is currently excluded.
9. No conflict with a published peak identity.

The unit conversion matters: Wikidata stores some statements in feet. The query
uses the statement's unit, converts feet to metres, and then applies the sanity
checks. Even so, seven records with impossible prominence/elevation pairs were
rejected rather than repaired. One example is Mount Humboldt: a recorded
prominence of 11,845 m against an elevation of 1,618 m. Thirty-seven records had
no elevation and 55 had no country statement; they remain in the report as
problems for a future review, not as invented facts.

## Identity matching

A candidate is excluded when any of these is true:

- Its canonical slug already belongs to a published peak, even if the source
  coordinates differ. Publishing under that id would create a collision.
- Its normalized name matches an existing peak with the same or a missing
  coordinate within 10 km.
- Its base name, with a leading `Mount`, `Mt` or `Mountain` removed, matches a
  peak within 5 km.
- Any existing peak is within 1 km, regardless of name.

These rules excluded 78 records, including Everest, Aconcagua, Denali, Mount
Logan, Mount Elbrus, Mont Blanc, Nanga Parbat, Mauna Kea, Mount Rainier, K2,
Kangchenjunga, Mount Kenya/Batian, Ojos del Salado, Dhaulagiri and Manaslu.
Some are name collisions and some are the same summit under another label:
Citlaltepetl is Pico de Orizaba, and Kanchenjunga is Kangchenjunga. The existing
peak identity is never rewritten.

Remaining candidates are deduplicated by normalized name, country and a 0.02°
(roughly 2 km) coordinate bucket. The strongest record is kept and the merged
QIDs are retained on the record. The qualification pass also collapses repeated
rows for one QID, keeping the strongest prominence/elevation claim. Equal claims
are tie-broken deterministically by coordinate and then lexical country/article,
so a SPARQL result order cannot silently change the output. The query uses
`MIN`, not `SAMPLE`, for the country and article aggregates; border countries
are therefore selected by a stable lexical rule, not by whichever row arrived
first.

## Shortlist selection

The shortlist is deliberately bounded at 350 so it stays reviewable:

- the 250 strongest candidates globally by prominence, elevation and article
  context; then
- the strongest remaining candidate for each unrepresented country; then
- the next strongest records until the cap is reached.

A second record with an already-used slug is skipped rather than renamed. The
score is only a prioritisation aid; it cannot approve or publish anything.

## Human review procedure

1. Start with `data/mountain-candidates.json` and the report. Confirm the QID,
   name, country, coordinate and prominence against the linked Wikidata item.
2. Add at least one independent supporting source (for example GNIS for a US
   summit, a national survey, or a publisher page) and check the coordinate
   against it. Do not copy Wikipedia prose.
3. Check access, closures, protected-area rules and sensitivity. This discovery
   pass did not assess any of them.
4. Create the candidate through the moderator API (`POST /api/candidates`) after
   adding the supporting source, or use an approved importer that calls the same
   candidate pipeline. Do not write directly to `published_places`.
5. Approve and publish as two separate moderator actions. Until then the record
   is private and unsearchable. A rejected candidate keeps its evidence and
   history.

No candidate should be published only because it has high prominence or a
Wikipedia article. The reviewer must be able to say why it is a real, distinct,
useful destination and where the evidence comes from.

## Reproduce

```bash
npm run discover:mountains
# or, using a saved SPARQL JSON response:
node scripts/discover-mountains.mjs --input /path/to/wikidata-mountains.json
```

The live query took 22 seconds in the final 30 November 2026 pass (a cached
repeat took under 2 seconds) and is bounded to 3,000 rows. Two consecutive live
runs produced identical output hashes. It uses a descriptive User-Agent and
retries transient failures. The
script reads the existing peak catalogue through Vite's SSR loader so the
published identities are the same ones the app uses; it does not maintain a
second copy.

## Limitations

- Wikidata is not complete. The 1,000 m prominence floor excludes many
  lower-prominence but locally important mountains, and recorded prominence is
  missing for many items.
- Elevation and prominence are self-reported community values. Unit-aware
  queries remove one class of error, not all of them.
- A Wikipedia article is not independent confirmation when it shares the same
  Wikidata item lineage. The candidate checks report this as one independent
  source, not two.
- Country is taken from a deterministic lexical choice among `P17` statements;
  border summits can be assigned one country only. Antarctica is excluded
  because the model requires a country and these items have no country statement.
- No access, closure, protection, cultural sensitivity or landowner check was
  made.
- No candidate was published. The 350 rows are a review queue, not public
  places, and the qualification is automated evidence triage, not human
  verification.

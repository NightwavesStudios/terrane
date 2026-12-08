# POI doability verification

Generated: 2026-12-08T00:27:17.621Z
Command: `npm run verify:doability`
Registry: v3

## Definition

A POI is doability-verified only when at least one exact, live outbound source from the source registry responds successfully and establishes that the named place is a place for the recorded activity. Wikipedia, Wikidata, OpenStreetMap, generic search links, identity-only references and client-rendered map shells never verify doability.

## Totals

- 84,644 records evaluated
- 22,626 doability-verified
- 62,018 unverified — excluded from every client payload, map layer, printed list and direct detail route, including summits
- 0 live URL checks, 25,020 reused from cache

## By category

| Category | Verified | Unverified |
| --- | ---: | ---: |
| activities | 5,189 | 23,900 |
| climbing | 17,342 | 35,285 |
| caves | 33 | 469 |
| peaks | 62 | 2,364 |

## Activity disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| backcountry-skiing | 0 | 10 | no_doability_source (10) |
| backpacking | 0 | 57 | no_doability_source (57) |
| bikepacking | 0 | 23 | no_accepted_doability_source (22) |
| canoeing | 116 | 439 | no_doability_source (391) |
| canyoning | 1 | 20 | no_doability_source (18) |
| cross-country-skiing | 184 | 555 | no_doability_source (358) |
| cycling-routes | 1,209 | 2,320 | no_doability_source (1,817) |
| freediving | 0 | 1 | no_doability_source (1) |
| gravel-cycling | 1 | 19 | no_doability_source (18) |
| hang-gliding | 0 | 3 | no_doability_source (2) |
| hiking | 60 | 431 | no_doability_source (394) |
| horseback-riding | 483 | 4,177 | no_doability_source (3,908) |
| kayaking | 5 | 3,780 | no_doability_source (3,777) |
| mountain-biking | 319 | 1,902 | no_accepted_doability_source (816) |
| mountaineering | 1 | 12 | no_doability_source (12) |
| open-water-swimming | 147 | 1,744 | no_doability_source (1,628) |
| paragliding | 2,033 | 451 | no_doability_source (373) |
| rafting | 0 | 5 | no_doability_source (4) |
| road-cycling | 5 | 4 | no_doability_source (3) |
| scrambling | 2 | 19 | no_doability_source (19) |
| scuba-diving | 47 | 1,149 | no_doability_source (745) |
| ski-touring | 104 | 696 | no_doability_source (531) |
| skiing | 34 | 1,365 | no_doability_source (1,213) |
| sledding | 89 | 997 | no_doability_source (957) |
| snorkeling | 0 | 4 | no_doability_source (3) |
| snowboarding | 4 | 496 | no_doability_source (491) |
| snowshoeing | 0 | 73 | no_doability_source (72) |
| stand-up-paddleboarding | 0 | 7 | no_accepted_doability_source (4) |
| surfing | 5 | 294 | no_doability_source (260) |
| trail-running | 178 | 950 | no_doability_source (658) |
| trekking | 0 | 11 | no_doability_source (7) |
| tubing | 0 | 51 | no_doability_source (51) |
| via-ferrata | 162 | 1,835 | no_doability_source (1,758) |

## Climbing disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| alpine-climbing | 786 | 1,485 | recorded_climbs_below_minimum (905) |
| bouldering | 4,746 | 18,103 | recorded_climbs_below_minimum (13,483) |
| climbing | 3,378 | 1,784 | no_doability_source (1,493) |
| ice-climbing | 9 | 298 | no_doability_source (152) |
| mixed-climbing | 7 | 43 | no_doability_source (28) |
| sport-climbing | 5,151 | 7,595 | recorded_climbs_below_minimum (4,319) |
| trad-climbing | 3,265 | 5,977 | recorded_climbs_below_minimum (3,965) |

## Cave disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| guided-caving | 0 | 4 | no_doability_source (4) |
| public-access-caves | 31 | 428 | no_doability_source (325) |
| show-caves | 2 | 37 | no_doability_source (32) |

## Summit disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| peak-bagging | 62 | 2,364 | no_doability_source (2,176) |

## Retained reference-only surfaces

No summit without a live exact doability source is exposed as a doable place on the map, in the summit catalogue, in search, in publisher-list rows or at a direct detail URL. Publisher-list records at /lists/:slug remain available as explicitly labelled publisher metadata, not as activity places: they render verified members only, and an empty list shows "All 0 peaks" with the non-doable note and no member links. Wikipedia, Wikidata and OpenStreetMap are discovery/identity candidates only. Range pages are built from verified summits only.

## Top failure reasons

| Reason | Records |
| --- | ---: |
| no_doability_source | 33,746 |
| recorded_climbs_below_minimum | 22,856 |
| no_accepted_doability_source | 1,962 |
| source_blocked | 1,608 |
| source_dead | 1,211 |
| source_unreachable | 400 |
| source_not_doability_page | 70 |
| social_or_aggregator_source | 67 |
| identity_only_source | 38 |
| source_name_mismatch | 30 |
| source_server_error | 22 |
| search_only_source | 8 |

## Source classes used by verified records

| Class | Records |
| --- | ---: |
| Exact Adventure Projects page | 17,342 |
| Operator / destination website | 4,054 |
| Exact specialist record | 883 |
| Government / land manager | 347 |

## Incremental operation

A second run with the same cache and `--max-age-days=7` reuses prior verdicts instead of refetching. Use `--force` to recheck every accepted URL. The weekly job is `npm run curate:weekly`.

Verdicts: `data/poi-doability-verdicts.json`; machine report: `data/poi-doability-report.json`; public gate: `public/data/verification.json`.

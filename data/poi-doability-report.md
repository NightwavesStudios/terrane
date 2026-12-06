# POI doability verification

Generated: 2026-12-06T21:16:31.465Z
Command: `npm run verify:doability`
Registry: v3

## Definition

A POI is doability-verified only when at least one exact, live outbound source from the source registry responds successfully and establishes that the named place is a place for the recorded activity. Wikipedia, Wikidata, OpenStreetMap, generic search links, identity-only references and client-rendered map shells never verify doability.

## Totals

- 88,546 records evaluated
- 8,049 doability-verified
- 80,497 unverified — excluded from every client payload, map layer, printed list and direct detail route, including summits
- 0 live URL checks, 10,054 reused from cache

## By category

| Category | Verified | Unverified |
| --- | ---: | ---: |
| activities | 5,170 | 23,919 |
| climbing | 2,783 | 49,844 |
| caves | 33 | 469 |
| peaks | 63 | 6,265 |

## Activity disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| backcountry-skiing | 0 | 10 | no_doability_source (10) |
| backpacking | 0 | 57 | no_doability_source (57) |
| bikepacking | 0 | 23 | no_accepted_doability_source (22) |
| canoeing | 116 | 439 | no_doability_source (391) |
| canyoning | 1 | 20 | no_doability_source (18) |
| cross-country-skiing | 183 | 556 | no_doability_source (358) |
| cycling-routes | 1,207 | 2,322 | no_doability_source (1,817) |
| freediving | 0 | 1 | no_doability_source (1) |
| gravel-cycling | 1 | 19 | no_doability_source (18) |
| hang-gliding | 0 | 3 | no_doability_source (2) |
| hiking | 60 | 431 | no_doability_source (394) |
| horseback-riding | 476 | 4,184 | no_doability_source (3,908) |
| kayaking | 5 | 3,780 | no_doability_source (3,777) |
| mountain-biking | 314 | 1,907 | no_accepted_doability_source (816) |
| mountaineering | 1 | 12 | no_doability_source (12) |
| open-water-swimming | 144 | 1,747 | no_doability_source (1,628) |
| paragliding | 2,032 | 452 | no_doability_source (373) |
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
| alpine-climbing | 118 | 2,153 | no_doability_source (2,115) |
| bouldering | 15 | 22,834 | no_doability_source (22,828) |
| climbing | 2,586 | 2,576 | no_doability_source (1,516) |
| ice-climbing | 0 | 307 | no_doability_source (306) |
| mixed-climbing | 2 | 48 | no_doability_source (47) |
| sport-climbing | 12 | 12,734 | no_doability_source (12,731) |
| trad-climbing | 50 | 9,192 | no_doability_source (9,170) |

## Cave disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| guided-caving | 0 | 4 | no_doability_source (4) |
| public-access-caves | 31 | 428 | no_doability_source (325) |
| show-caves | 2 | 37 | no_doability_source (32) |

## Summit disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| peak-bagging | 63 | 6,265 | no_doability_source (6,052) |

## Retained reference-only surfaces

No summit without a live exact doability source is exposed as a doable place on the map, in the summit catalogue, in search, in publisher-list rows or at a direct detail URL. Publisher-list records at /lists/:slug remain available as explicitly labelled publisher metadata, not as activity places: they render verified members only, and an empty list shows "All 0 peaks" with the non-doable note and no member links. Wikipedia, Wikidata and OpenStreetMap are discovery/identity candidates only. Range pages are built from verified summits only.

## Top failure reasons

| Reason | Records |
| --- | ---: |
| no_doability_source | 75,458 |
| no_accepted_doability_source | 1,962 |
| source_dead | 1,233 |
| source_blocked | 1,231 |
| source_unreachable | 366 |
| source_not_doability_page | 70 |
| social_or_aggregator_source | 67 |
| identity_only_source | 46 |
| source_name_mismatch | 43 |
| source_server_error | 13 |
| search_only_source | 8 |

## Source classes used by verified records

| Class | Records |
| --- | ---: |
| Operator / destination website | 4,045 |
| Exact Adventure Projects page | 2,783 |
| Exact specialist record | 881 |
| Government / land manager | 340 |

## Incremental operation

A second run with the same cache and `--max-age-days=7` reuses prior verdicts instead of refetching. Use `--force` to recheck every accepted URL. The weekly job is `npm run curate:weekly`.

Verdicts: `data/poi-doability-verdicts.json`; machine report: `data/poi-doability-report.json`; public gate: `public/data/verification.json`.

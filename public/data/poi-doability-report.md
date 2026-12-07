# POI doability verification

Generated: 2026-12-07T21:54:39.425Z
Command: `npm run verify:doability`
Registry: v3

## Definition

A POI is doability-verified only when at least one exact, live outbound source from the source registry responds successfully and establishes that the named place is a place for the recorded activity. Wikipedia, Wikidata, OpenStreetMap, generic search links, identity-only references and client-rendered map shells never verify doability.

## Totals

- 84,644 records evaluated
- 8,785 doability-verified
- 75,859 unverified — excluded from every client payload, map layer, printed list and direct detail route, including summits
- 0 live URL checks, 10,040 reused from cache

## By category

| Category | Verified | Unverified |
| --- | ---: | ---: |
| activities | 5,179 | 23,910 |
| climbing | 3,513 | 49,114 |
| caves | 33 | 469 |
| peaks | 60 | 2,366 |

## Activity disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| backcountry-skiing | 0 | 10 | no_doability_source (10) |
| backpacking | 0 | 57 | no_doability_source (57) |
| bikepacking | 0 | 23 | no_accepted_doability_source (22) |
| canoeing | 116 | 439 | no_doability_source (391) |
| canyoning | 1 | 20 | no_doability_source (18) |
| cross-country-skiing | 183 | 556 | no_doability_source (358) |
| cycling-routes | 1,209 | 2,320 | no_doability_source (1,817) |
| freediving | 0 | 1 | no_doability_source (1) |
| gravel-cycling | 1 | 19 | no_doability_source (18) |
| hang-gliding | 0 | 3 | no_doability_source (2) |
| hiking | 60 | 431 | no_doability_source (394) |
| horseback-riding | 481 | 4,179 | no_doability_source (3,908) |
| kayaking | 5 | 3,780 | no_doability_source (3,777) |
| mountain-biking | 314 | 1,907 | no_accepted_doability_source (816) |
| mountaineering | 1 | 12 | no_doability_source (12) |
| open-water-swimming | 146 | 1,745 | no_doability_source (1,628) |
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
| alpine-climbing | 150 | 2,121 | no_doability_source (2,115) |
| bouldering | 20 | 22,829 | no_doability_source (22,828) |
| climbing | 3,256 | 1,906 | no_doability_source (1,516) |
| ice-climbing | 1 | 306 | no_doability_source (306) |
| mixed-climbing | 2 | 48 | no_doability_source (47) |
| sport-climbing | 14 | 12,732 | no_doability_source (12,731) |
| trad-climbing | 70 | 9,172 | no_doability_source (9,170) |

## Cave disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| guided-caving | 0 | 4 | no_doability_source (4) |
| public-access-caves | 31 | 428 | no_doability_source (325) |
| show-caves | 2 | 37 | no_doability_source (32) |

## Summit disciplines

| Discipline | Doability verified | Unverified | Top reason |
| --- | ---: | ---: | --- |
| peak-bagging | 60 | 2,366 | no_doability_source (2,176) |

## Retained reference-only surfaces

No summit without a live exact doability source is exposed as a doable place on the map, in the summit catalogue, in search, in publisher-list rows or at a direct detail URL. Publisher-list records at /lists/:slug remain available as explicitly labelled publisher metadata, not as activity places: they render verified members only, and an empty list shows "All 0 peaks" with the non-doable note and no member links. Wikipedia, Wikidata and OpenStreetMap are discovery/identity candidates only. Range pages are built from verified summits only.

## Top failure reasons

| Reason | Records |
| --- | ---: |
| no_doability_source | 71,582 |
| no_accepted_doability_source | 1,962 |
| source_dead | 1,271 |
| source_blocked | 456 |
| source_unreachable | 360 |
| source_not_doability_page | 70 |
| social_or_aggregator_source | 67 |
| identity_only_source | 38 |
| source_name_mismatch | 32 |
| source_server_error | 13 |
| search_only_source | 8 |

## Source classes used by verified records

| Class | Records |
| --- | ---: |
| Operator / destination website | 4,046 |
| Exact Adventure Projects page | 3,513 |
| Exact specialist record | 881 |
| Government / land manager | 345 |

## Incremental operation

A second run with the same cache and `--max-age-days=7` reuses prior verdicts instead of refetching. Use `--force` to recheck every accepted URL. The weekly job is `npm run curate:weekly`.

Verdicts: `data/poi-doability-verdicts.json`; machine report: `data/poi-doability-report.json`; public gate: `public/data/verification.json`.

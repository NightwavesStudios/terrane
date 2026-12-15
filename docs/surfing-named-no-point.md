# Surf breaks named by official pages

Status: **five named breaks are published** in `data/surfing/` from official
tourism, park and contest pages: Pipeline, Teahupo'o, Cloudbreak, Nazaré and
Bells Beach. The other names below are **not published**: no point meets the
rules.

Why this file exists: these official pages name real breaks, but the
OpenStreetMap node either does not exist, exists without a surf tag, or was not
tested. The owner decides what, if anything, to do with each remaining name.

How the OSM column was made: `scripts/surfing/name_check.py` reads the country
extract and answers whether any node carries that name on any tag. "No node"
means the name is absent from the extract. "Untested" means the extract was not
downloaded in that run; nothing is guessed. Check date for the OSM column:
2026-12-14; updated 2026-12-15 for the five published breaks.

## Published from official pages

| Name | Country | Region | Point | Source page |
|---|---|---|---|---|
| Pipeline | United States | Hawaii | 21.66667, -158.05 | World Surf League, Billabong Pipe Masters event guide (21°40' N, 158°03' W) |
| Teahupo'o | French Polynesia | Tahiti | -17.866565, -149.254094 | Tahiti Tourisme, Taiarapu-Ouest - Teahupo'o |
| Cloudbreak | Fiji | Fiji | -17.8577, 177.2018 | World Surf League, Fiji Pro event guide (17.8577° S, 177.2018° E) |
| Nazaré | Portugal | Leiria | 39.610439, -9.083399 | Visit Portugal, Praia do Norte - Nazaré map link |
| Bells Beach | Australia | Victoria | -38.367384, 144.283471 | Surf Coast Shire, Bells Beach Surfing Recreational Reserve |

Each record takes only what its page states: the name, the location, the point
and, where the page names one, the break type. No page text or image is copied.
The sources and their licence notes are in `data/surfing/sources.json`.

## Names with no publishable point

| Name | Page that names it | What the page says about where it is | OSM node for that name |
|---|---|---|---|
| Coxos | visitportugal.com, Ericeira | A break of Ericeira, "Europe's first World Surfing Reserve", in the Lisboa region | Yes, 1 node; not tagged as a surf break |
| Ribeira d'Ilhas | visitportugal.com, Ericeira | A break of the Ericeira reserve, Lisboa region | No node |
| São Lourenço | visitportugal.com | Named among the Ericeira area breaks | Yes, 56 nodes, a common place name; none tagged as a surf break |
| Frigates | fiji.travel | "An offshore reef break" that "rises up out of the deep water at Frigates Passage", off the Coral Coast | No node |
| Namotu Lefts | fiji.travel | A reef break beside Namotu Island, next to Tavarua, in the Mamanuca islands | No node |
| Wilkes Passage | fiji.travel | A right-hand break in the Mamanuca islands, near Nadi | No node |
| Bula Bowls | fiji.travel | A reef break "about 10 minutes offshore" of Qamea Island, northern Fiji | No node |
| Kavas | fiji.travel | A reef break near Qamea Island and Taveuni | No node |
| Natadola Bay | fiji.travel | A beachfront break on the Coral Coast | No node |
| Suva Reef Lighthouse | fiji.travel | A right-hander at the entrance to Suva Harbour | No node |
| Waimea Bay | sanctuaries.noaa.gov | Named in the page opening as a break where "ocean swells explode on solid reefs" | Yes, 2 nodes; not tagged as a surf break |
| Mavericks | sanctuaries.noaa.gov | Named in the page opening among the sanctuary breaks | Untested: the California extract was not downloaded |
| Steamer Lane | sanctuaries.noaa.gov | Named among the sanctuary breaks; the page lists Pleasure Point and Capitola Beach in the same Santa Cruz area | Untested: the California extract was not downloaded |
| Windansea | visitcalifornia.com | Listed among California surf spots; a beach in La Jolla | Untested: the California extract was not downloaded |
| Somo, Loredo, El Sardinero | cantabriaspain.co.uk | Beaches of Cantabria, near Santander | No surf-tagged node: the Cantabria scan found 5 nodes in region, all shops or a brand |
| Johanna, Manly Beach, The Pass | australia.com, Parks Victoria | Ocean beaches and a point break in Victoria and New South Wales | Untested: the Australia extract was not downloaded |

## What the gap is

- 5 named breaks are published from official pages.
- 20 names remain listed above with no point we can publish.
- The OSM column is the 2026-12-14 check; the five published names were added
  on 2026-12-15.

Two names that these pages also use, Cave and Crazy Left, are already in the
catalogue because OpenStreetMap holds a tagged node for each.

# Surf breaks that official pages name, with no point in our data

Status: **not published**. Nothing in this file is a record in
`data/surfing/`. No coordinates are given, because none is known.

Why this file exists: the tourism pages below name real breaks, but the
OpenStreetMap node either does not exist, exists without a surf tag, or was not
tested. The owner decides what, if anything, to do with each name.

How the OSM column was made: `scripts/surfing/name_check.py` reads the country
extract and answers whether any node carries that name on any tag. "No node"
means the name is absent from the extract. "Untested" means the extract was not
downloaded in that run; nothing is guessed.

Check date: 2026-12-14.

| Name | Page that names it | What the page says about where it is | OSM node for that name |
|---|---|---|---|
| Nazaré | visitportugal.com Surf Breakers Guide | One of the "giants of Nazaré" in the Centre region, next to Peniche, Figueira da Foz, Mira and Barra | Yes, 63 nodes (town, beach, streets); none tagged as a surf break |
| Coxos | visitportugal.com, Ericeira | A break of Ericeira, "Europe's first World Surfing Reserve", in the Lisboa region | Yes, 1 node; not tagged as a surf break |
| Ribeira d'Ilhas | visitportugal.com, Ericeira | A break of the Ericeira reserve, Lisboa region | No node |
| São Lourenço | visitportugal.com | Named among the Ericeira area breaks | Yes, 56 nodes, a common place name; none tagged as a surf break |
| Cloudbreak | fiji.travel, "Fiji's Top Surf Breaks" | "In the southern Mamanuca islands", a reef wave near Tavarua Island | Yes, 4 nodes; none tagged as a surf break |
| Frigates | fiji.travel | "An offshore reef break" that "rises up out of the deep water at Frigates Passage", off the Coral Coast | No node |
| Namotu Lefts | fiji.travel | A reef break beside Namotu Island, next to Tavarua, in the Mamanuca islands | No node |
| Wilkes Passage | fiji.travel | A right-hand break in the Mamanuca islands, near Nadi | No node |
| Bula Bowls | fiji.travel | A reef break "about 10 minutes offshore" of Qamea Island, northern Fiji | No node |
| Kavas | fiji.travel | A reef break near Qamea Island and Taveuni | No node |
| Natadola Bay | fiji.travel | A beachfront break on the Coral Coast | No node |
| Suva Reef Lighthouse | fiji.travel | A right-hander at the entrance to Suva Harbour | No node |
| Waimea Bay | sanctuaries.noaa.gov | Named in the page opening as a break where "ocean swells explode on solid reefs" | Yes, 2 nodes; not tagged as a surf break |
| Pipeline (ʻEhukai) | sanctuaries.noaa.gov | "North Shore break" on Oʻahu, Hawaii, waves that "detonate over a shallow reef" | Yes, 1 node; not tagged as a surf break |
| Mavericks | sanctuaries.noaa.gov | Named in the page opening among the sanctuary breaks | Untested: the California extract was not downloaded |
| Steamer Lane | sanctuaries.noaa.gov | Named among the sanctuary breaks; the page lists Pleasure Point and Capitola Beach in the same Santa Cruz area | Untested: the California extract was not downloaded |
| Windansea | visitcalifornia.com | Listed among California surf spots; a beach in La Jolla | Untested: the California extract was not downloaded |
| Teahupo'o | tahititourisme.com | "The Hava'e pass at Teahupo'o", "south of Tahiti Iti"; a pass over reef | Untested: Geofabrik has no Tahiti extract |
| Somo, Loredo, El Sardinero | cantabriaspain.co.uk | Beaches of Cantabria, near Santander | No surf-tagged node: the Cantabria scan found 5 nodes in region, all shops or a brand |
| Bells Beach, Johanna, Manly Beach, The Pass | australia.com, Parks Victoria | Ocean beaches and a point break in Victoria and New South Wales | Untested: the Australia extract was not downloaded |

## The strongest five were not published

The five most famous names on these pages are **Teahupo'o**, which Tahiti
Tourisme calls "the Hava'e pass at Teahupo'o, south of Tahiti Iti";
**Cloudbreak**, which fiji.travel places "in the southern Mamanuca islands"
beside Tavarua Island; **Pipeline**, which sanctuaries.noaa.gov calls the North
Shore break on O'ahu where waves "detonate over a shallow reef"; **Nazaré**,
which visitportugal.com lists with the "giants" of the Centre region; and
**Bells Beach**, which australia.com and Parks Victoria name as a Victorian surf
beach. Four of the five have an OpenStreetMap node with that name but no surf
tag, and Teahupo'o has no extract to test. None of them has a point we can
publish under the rules.

## What the gap is

- 20 names across 7 official pages.
- 6 have a node with that name, and none of those nodes carries a surf tag.
- 7 have no node at all.
- 7 are untested.
- 0 have a point we can publish today.

Two names that these pages also use, Cave and Crazy Left, are already in the
catalogue because OpenStreetMap holds a tagged node for each.

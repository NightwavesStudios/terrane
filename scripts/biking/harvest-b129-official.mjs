#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-twenty-ninth queue batch: the next 45 queued regions in
 * order, starting at fr-essonne — the last 3 France admin-1 departments (Essonne, Seine-et-Marne,
 * Val-de-Marne) and the first 42 Russia federal subjects (Natural Earth 10m Admin 1).
 *
 * France: same check as batches 126 to 128 (parent region checks, no reusable MTB route-line feed).
 *
 * Russia: the Ministry of Natural Resources (mnr.gov.ru) OOPT tourist-route registry lists cycling
 * routes as text passports with no GPX, KML or GeoJSON route lines; the national park "Smolenskoye
 * Poozerye" (FGBU, Ministry of Natural Resources) publishes official bicycle route GPX files
 * (velo2020.gpx network and SapshoVelo23_2024.gpx), which are imported as official trails for
 * ru-smolensk and the OpenStreetMap map-only fill for that region is withheld. Other Russian regions
 * in this batch have no reusable official route-line feed found and stay map-only.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-22";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "fr-essonne",
  "fr-seien-et-marne",
  "fr-val-de-marne",
  "ru-gorno-altay",
  "ru-pskov",
  "ru-krasnodar",
  "ru-karachay-cherkess",
  "ru-kabardin-balkar",
  "ru-north-ossetia",
  "ru-ingush",
  "ru-chechnya",
  "ru-dagestan",
  "ru-murmansk",
  "ru-karelia",
  "ru-leningrad",
  "ru-kaliningrad",
  "ru-smolensk",
  "ru-bryansk",
  "ru-kursk",
  "ru-belgorod",
  "ru-voronezh",
  "ru-rostov",
  "ru-buryat",
  "ru-tuva",
  "ru-chita",
  "ru-amur",
  "ru-yevrey",
  "ru-khabarovsk",
  "ru-primor-ye",
  "ru-tyumen",
  "ru-kurgan",
  "ru-omsk",
  "ru-novosibirsk",
  "ru-chelyabinsk",
  "ru-altay",
  "ru-orenburg",
  "ru-saratov",
  "ru-astrakhan",
  "ru-volgograd",
  "ru-crimea",
  "ru-maga-buryatdan",
  "ru-sakhalin",
  "ru-sevastopol",
  "ru-chukchi-autonomous-okrug-west",
  "ru-chukchi-autonomous-okrug-east",
];

const CHECKS_BY_PREFIX = {
  ug: {
    name: "Uganda Wildlife Authority (ugandawildlife.org), National Forestry Authority GIS pages, Uganda Tourism Board (visituganda.com) and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_uga_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_uga_roads",
    reason:
      "no reusable MTB route-line feed: the earlier official check found no accessible named route-line feed — the National Forestry Authority offers only a forest-reserve shapefile, and the national geoportal holds park boundaries without trails; the Uganda Wildlife Authority (ugandawildlife.org), NFA (nfa.go.ug) and Uganda Tourism Board (visituganda.com) loaded with no GPX, KML, GeoJSON, mountain-bike or cycling links on their pages; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The National Forestry Authority publishes only a forest-reserve shapefile and the national geoportal holds park boundaries without trails; the Uganda Wildlife Authority (ugandawildlife.org), NFA (nfa.go.ug) and Uganda Tourism Board (visituganda.com) publish visitor and conservation pages with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  cd: {
    name: "Ministère du Tourisme (tourisme.gouv.cd), Office National du Tourisme (officetourisme.cd) and ICCN (iccn.cd)",
    url: "https://tourisme.gouv.cd/accueil",
    licence: "government-work-attribution",
    licenceUrl: "https://tourisme.gouv.cd/accueil",
    reason:
      "no reusable official MTB route-line feed was found: the Ministry of Tourism (tourisme.gouv.cd) and the Office National du Tourisme (officetourisme.cd) publish park and destination pages in text, and ICCN (iccn.cd), which manages the national parks, publishes protected-area pages with no GPX, KML or GeoJSON route lines; OSM/HDX road layers hold general roads only; community and private sites such as Komoot, Wikiloc and tour-operator pages are not official",
    sourceType:
      "The Ministry of Tourism (tourisme.gouv.cd), the Office National du Tourisme (officetourisme.cd) and ICCN (iccn.cd) publish destination and protected-area pages in text with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; community and private sites such as Komoot, Wikiloc and tour-operator pages are not official",
  },
  dk: {
    name: "GeoDanmark / SDFI — GeoFA Facilitet_linje (Mountainbikerute) and Naturstyrelsen Friluftsguiden",
    url: "https://geofa.geodanmark.dk/ows/fkg/fkg",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason:
      "Denmark already has an official MTB route-line feed — GeoFA Facilitet_linje rute_ty_k=4 (Mountainbikerute), harvested into the parent Denmark country record (216 official trails among 1,546 trails); those official and map-only trails are already published in the parent record and are not republished for these five admin-1 regions; Naturstyrelsen Friluftsguiden also lists cycling and official state MTB tracks with per-track GPX downloads, but the nationwide MTB register is GeoFA and it is held in the parent record; OSM/HDX road layers hold general roads only; private and community trail sites are not official",
    sourceType:
      "The GeoFA Facilitet_linje Mountainbikerute register (CC-BY-4.0) was already harvested into the parent Denmark country record; the five admin-1 regions are part of that country record and its official and map-only trails are not republished; Naturstyrelsen Friluftsguiden publishes per-track GPX downloads for official state MTB tracks; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites are not official",
  },
  mg: {
    name: "Office National du Tourisme de Madagascar (madagascar-tourisme.com), Madagascar National Parks (parcs-madagascar.com) and OSM/HDX road datasets",
    url: "https://madagascar-tourisme.com/fr/vos-envies/trekking-rando",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mdg_roads",
    reason:
      "no reusable MTB route-line feed from an official source: the national tourism office (madagascar-tourisme.com) publishes trekking and activity pages in text with no route geometry or GPX downloads; Madagascar National Parks (parcs-madagascar.com), an association under the Ministry of the Environment, publishes park visitor pages with activities and facilities but no route files; OSM/HDX road layers hold general roads only; the GPX circuits on vtt.mg, UtagawaVTT, Bikemap and the Mbike tour operator are private or community sites and are not official",
    sourceType:
      "The Office National du Tourisme de Madagascar (madagascar-tourisme.com) publishes trekking and activity pages in text with no route geometry or GPX downloads; Madagascar National Parks (parcs-madagascar.com) publishes park visitor pages listing activities and facilities with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; the GPX circuits on vtt.mg, UtagawaVTT, Bikemap and the Mbike tour operator are private or community sites and are not official",
  },
  ph: {
    name: "Department of Tourism (tourism.gov.ph), DENR, NAMRIA Geoportal Philippines and OpenRoads Geostore",
    url: "https://geoportal.gov.ph/",
    licence: "government-work-attribution",
    licenceUrl: "https://geoportal.gov.ph/",
    reason:
      "no reusable official MTB route-line feed was found: Geoportal Philippines (NAMRIA) carries base maps, land cover and roads, with unrestricted layers downloaded by email request, and holds no cycling or mountain-bike route lines; OpenRoads Geostore (openroads.gov.ph) stores road-project KML only; the Department of Tourism and DENR publish destination pages in text with no GPX, KML or GeoJSON route files; community GPX on waypoints.ph and club event GPX on audax.ph are not official; OSM/HDX road layers hold general roads only",
    sourceType:
      "Geoportal Philippines (NAMRIA) holds base maps, land cover and roads with no cycling or mountain-bike route lines; OpenRoads Geostore (openroads.gov.ph) holds road-project KML only; the Department of Tourism and DENR publish destination pages in text with no route files; community GPX on waypoints.ph and club event GPX on audax.ph are not official; OSM/HDX road layers hold general roads with no trail or cycling route layer",
  },
  sm: {
    name: "Visit San Marino (visitsanmarino.com) official tourism itineraries and the Cadastre and Cartography Office",
    url: "https://www.visitsanmarino.com/pub1/VisitSM/luogo/ITINERARI-NATURALISTICI/Il-cammino-del-Titano.html",
    licence: "government-work-attribution",
    licenceUrl: "https://www.visitsanmarino.com/",
    reason:
      "no reusable official MTB route-line feed was found: Visit San Marino, the official tourism site, publishes walking and naturalistic itinerary pages in text with no GPX, KML or GeoJSON downloads; the GPX for the Cammino di San Marino stages is hosted on a third-party site (thelovelyplaces.com), and the 14 numbered MTB routes with GPX on sanmarinocycling.com come from San Marino Cycling Experience, a private cycling association and tour operator, not from a government body; the Cadastre and Cartography Office publishes boundaries and cadastral mapping only; Trailforks is private; OSM/HDX road layers hold general roads only",
    sourceType:
      "Visit San Marino (official tourism site) publishes itinerary pages in text with no route files; GPX for one walking route is hosted on a third-party site; the MTB routes with GPX on sanmarinocycling.com come from a private cycling association and operator, not a government body; the Cadastre and Cartography Office publishes boundaries and cadastral mapping only; Trailforks is private; OSM/HDX road layers hold general roads with no trail or cycling route layer",
  },
  tz: {
    name: "TANAPA (tanzaniaparks.go.tz), Tanzania Tourist Board (tanzaniatourism.go.tz) and Ngorongoro Conservation Area Authority",
    url: "https://tanzaniaparks.go.tz/pages/tourism-products",
    licence: "government-work-attribution",
    licenceUrl: "https://tanzaniaparks.go.tz/",
    reason:
      "no reusable official MTB route-line feed was found: TANAPA publishes a cycling guidelines PDF and text descriptions of the Kilimanjaro Shira Plateau and Kilema cycling routes, and its tourist guide maps are PDF park and access maps, with no GPX, KML or GeoJSON route lines; the Tanzania Tourist Board and Ngorongoro Conservation Area Authority publish destination and park pages in text; OSM/HDX road layers hold general roads only; private and community sites such as Trailforks are not official",
    sourceType:
      "TANAPA publishes a cycling guidelines PDF and text route descriptions, and its tourist guide maps are PDF park maps with no route-line files; the Tanzania Tourist Board and Ngorongoro Conservation Area Authority publish destination and park pages in text; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community sites such as Trailforks are not official",
  },
  ng: {
    name: "Nigerian Tourism Development Authority (ntda.gov.ng), Office of the Surveyor-General of the Federation (osgof.gov.ng) and the Federal Ministry of Tourism",
    url: "https://ntda.gov.ng/about.us.php",
    licence: "government-work-attribution",
    licenceUrl: "https://ntda.gov.ng/",
    reason:
      "no reusable official MTB route-line feed was found: the Nigerian Tourism Development Authority (ntda.gov.ng) and the Federal Ministry of Tourism publish regulatory, destination and news pages in text with no route files; the Office of the Surveyor-General of the Federation (osgof.gov.ng) provides maps and coordinates on request and publishes no trail or cycling layer; the Ride Abuja GPX on rideabuja.com comes from 76 Cycling Club, a private club event, not from a government body; Bikemap, Trailforks and other community GPX sites are not official; HDX and AmeriGEOSS road layers are OpenStreetMap or main-road data only",
    sourceType:
      "NTDA and the Federal Ministry of Tourism publish text and destination pages with no route files; the Office of the Surveyor-General of the Federation provides maps on request and publishes no trail or cycling layer; the Ride Abuja GPX comes from a private cycling club event (76 Cycling Club); Bikemap and Trailforks are community or private; HDX and AmeriGEOSS layers hold OSM or main roads with no trail or cycling route layer",
  },
  ax: {
    name: "Government of Aland open geodata (kartor.ax), Visit Aland and the Aland cycling strategy",
    url: "https://www.kartor.ax/pages/laddaner",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/deed.sv",
    reason:
      "no reusable official MTB route-line feed was found: the Government of Aland open geodata on kartor.ax is licensed CC BY 4.0 and includes the Cykelleder feature service (cykelleder_gdb: layer cykelleder_nyare with 90 road-link polylines and a layer named test with 11 named routes such as Mariehamn - Joamala kyrka - Onningby and Hammarland - Skarpnato) and the Vandringsstigar hiking-trail feature services, but the Cykelleder lines are segments of public roads used by signposted on-road bicycle touring routes (the Aland cycling strategy states the 300 km of cykelleder follow low-traffic roads and are not separated from car traffic), not off-road mountain-bike trails, and the Vandringsstigar layers are walking trails where cycling is not designated; Visit Aland publishes maps as PDF/issuu and a hiking/nature trail web map; Trailforks and Bikemap are private or community; OSM/HDX roads hold general roads only; mapped MTB trails stay map-only",
    sourceType:
      "kartor.ax open geodata (CC BY 4.0) has the Cykelleder feature service of public-road links for signposted on-road cycle touring routes and Vandringsstigar hiking trails, neither an MTB trail layer; Visit Aland publishes PDF/issuu maps and a hiking web map; the Aland cycling strategy is a PDF plan; Trailforks and Bikemap are private or community; OSM/HDX road layers hold general roads only",
  },
  ua: {
    name: "State Agency for Tourism Development of Ukraine (map.tourism.gov.ua), data.gov.ua, Zakarpattia tourism register and national parks",
    url: "https://map.tourism.gov.ua/routes",
    licence: "government-work-attribution",
    licenceUrl: "https://tourism.gov.ua/",
    reason:
      "no reusable official MTB route-line feed was found: the national tourism routes portal map.tourism.gov.ua publishes route pages in text with no GPX, KML or GeoJSON downloads; the data.gov.ua open portal and the Kyiv city open data portal publish the Kyiv bicycle network as GeoJSON with a free-use licence, but it is a city street layer of bike lanes, shared lanes and paths, not mountain-bike trails; the Zakarpattia regional tourism register is a PDF and page list without route geometry; the Kremenetski Hory national park cycling routes are text pages; the from-park-to-park project GPX files sit in a Google Drive folder for a community grant project and karpaty.rocks is a private GPS archive (OSM-derived); OSM/HDX roads hold general roads only",
    sourceType:
      "map.tourism.gov.ua publishes route pages in text with no route files; data.gov.ua and data.kyivcity.gov.ua hold a Kyiv city bicycle-lane GeoJSON (street lanes, shared lanes and paths) with free-use terms, not MTB trails; the Zakarpattia tourism register is a PDF list; national park cycling pages are text; the from-park-to-park GPX is a community grant project on Google Drive and karpaty.rocks is a private OSM-derived archive; OSM/HDX road layers hold general roads only",
  },
  nr: {
    name: "Government of Nauru (nauru.gov.nr), Nauru Tourism Office and Lands and Survey",
    url: "https://nauru.gov.nr/",
    licence: "government-work-attribution",
    licenceUrl: "https://nauru.gov.nr/",
    reason:
      "no reusable official MTB route-line feed was found: the Government of Nauru site covers departments including Lands and Survey and publishes no trail or cycling route layer or file downloads; the Nauru Tourism Office trail works (Eaguabaran Trail, Ganakoro Trail, Chiselled Arched Trail, Hambruch Trail) are reported in text news by the Pacific Tourism Organisation with no route lines, map files or GPX; the SPREP and HDX layers are OpenStreetMap roads and road-surface data only; community and GIS reseller sites are not official",
    sourceType:
      "Government of Nauru and the Nauru Tourism Office publish text pages and news about trail maintenance with no route geometry or GPX; SPREP and HDX layers are OSM roads and road-surface data; no official trail or cycling layer was found",
  },
  wf: {
    name: "Wallis and Futuna tourism site (wallis-futuna.travel), Prefecture at wallis-et-futuna.gouv.fr and the 2020-2025 tourism strategy",
    url: "https://wallis-futuna.travel/cartes",
    licence: "government-work-attribution",
    licenceUrl: "https://www.wallis-et-futuna.gouv.fr/",
    reason:
      "no reusable official MTB route-line feed was found: the official tourism site publishes the Wallis and Futuna island maps as PDF only; the Prefecture / Administration superieure cartography pages publish tourist and road maps as PDF; the 2020-2025 tourism strategy mentions hiking trails on Futuna in text only; SPREP and HDX layers are OpenStreetMap roads; no official GPX, KML or GeoJSON route files were found",
    sourceType:
      "wallis-futuna.travel publishes island maps as PDF; wallis-et-futuna.gouv.fr publishes tourist and road maps as PDF; the tourism strategy is a PDF in text; SPREP and HDX layers are OSM roads; no official route-line files",
  },
  pw: {
    name: "PALARIS (Palau Automated Land and Resources Information System), Bureau of Tourism and Palau Visitors Authority",
    url: "https://www.palaugov.pw/palaris",
    licence: "government-work-attribution",
    licenceUrl: "https://www.palaugov.pw/",
    reason:
      "no reusable official MTB route-line feed was found: the PALARIS national geospatial office publishes its data hub free of charge, and the only trail layer found from the PALARIS account is Palau_HikingTrails_2022 (hiking trails, not a cycling or MTB route layer); the Ministry of HRCTD Bureau of Tourism and the Palau Visitors Authority hiking trail initiative (Rael Kedam trail system, Airai, Aimeliik and Ngchesar) is a hiking programme reported in text; the Palau Country Data Hub open data page holds statistical and gallery layers with no cycling routes; HDX layers are OpenStreetMap roads only; community GPX sites are not official",
    sourceType:
      "PALARIS data hub has Palau_HikingTrails_2022 (hiking trails) and other authoritative geospatial layers, but no cycling or MTB route layer; the Bureau of Tourism and Palau Visitors Authority hiking trail initiative is text news; Palau Country Data Hub holds statistics and gallery layers; HDX layers are OSM roads",
  },
  sh: {
    name: "St Helena Government (sainthelena.gov.sh), Ascension Island Government (ascension.gov.ac) and Tristan da Cunha Government (tristandc.com)",
    url: "https://www.sainthelena.gov.sh/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.sainthelena.gov.sh/",
    reason:
      "no reusable official MTB route-line feed was found: the St Helena Government site publishes trail opening news and walking-trail pages in text, with no cycling route layer, GPX, KML or GeoJSON; the Ascension Island Government publishes a What to See and Do visitor guide as PDF and Letterbox Walks as text; the Tristan da Cunha Government site publishes news and heritage pages in text; mountain-bike trail maps on Saint Helena are provided by private rental operator Island Packers with no open reuse licence; OSM and HDX layers hold general roads only",
    sourceType:
      "St Helena Government, Ascension Island Government and Tristan da Cunha Government publish walking-trail and visitor pages in text or PDF; private operator maps have no open reuse licence; HDX layers are OSM roads; no official cycling route-line files",
  },
  ck: {
    name: "Cook Islands Tourism (cookislands.travel), Infrastructure Cook Islands and the island administrations",
    url: "https://cookislands.travel/experiences/land",
    licence: "government-work-attribution",
    licenceUrl: "https://cookislands.travel/",
    reason:
      "no reusable official MTB route-line feed was found: the Cook Islands Tourism site describes cycling and guided mountain-bike treks in text with no route lines, map files or GPX; Infrastructure Cook Islands publishes the National Roads and Drainage Policy as PDF and road data with no cycling trail layer; the Aitutaki and island plans mention walkway and cycle trails as proposals in PDF; guided tours and community or commercial GPX sites are not official; HDX layers are OSM roads only",
    sourceType:
      "cookislands.travel describes cycling in text; Infrastructure Cook Islands publishes road policy and road data in PDF only; island plans mention trails as proposals in text; HDX layers are OSM roads; no official route-line files",
  },
  as: {
    name: "National Park Service National Park of American Samoa (nps.gov/npsa), American Samoa Government and Visit American Samoa (visitamericansamoa.org)",
    url: "https://www.nps.gov/npsa/planyourvisit/trails.htm",
    licence: "government-work-attribution",
    licenceUrl: "https://www.nps.gov/npsa/",
    reason:
      "no reusable official MTB route-line feed was found: the National Park Service trail pages list hiking trails in text and the park visitor guides and maps are PDF or JPG, with no GPX, KML or GeoJSON; the park compendium allows bicycles only on public roads and closes Mt. Alava Road to bicycle use; the Visit American Samoa tourism site describes walking and biking in text; American Samoa Government pages publish no cycling route layer; HDX layers are OSM roads only; community trail apps are not official",
    sourceType:
      "NPS trail pages are text and park maps are PDF or JPG with no route-line files; NPS rules allow biking only on public roads; Visit American Samoa is text; HDX layers are OSM roads; no official route-line files",
  },
  ai: {
    name: "Anguilla Tourist Board (ivisitanguilla.com) and the Anguilla Government",
    url: "https://ivisitanguilla.com/sports/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.ai/",
    reason:
      "no reusable official MTB route-line feed was found: the Anguilla Tourist Board site describes road cycling and lists bike rental outfitters in text with no route geometry or GPX; the Anguilla Government publishes no cycling or trail route layer; guided trail cycling tours are commercial offers; the Anguilla geodata and HDX layers are OSM roads and boundaries only; community and GIS reseller sites are not official",
    sourceType:
      "ivisitanguilla.com describes cycling and rental outfitters in text; the Anguilla Government publishes no trail or cycling layer; HDX layers are OSM roads; no official route-line files",
  },
  ag: {
    name: "Antigua and Barbuda Tourism Authority (visitantiguabarbuda.com), the Government of Antigua and Barbuda and the Forestry Unit",
    url: "https://www.visitantiguabarbuda.com/things-to-do/antigua-barbuda-hiking-trails",
    licence: "government-work-attribution",
    licenceUrl: "https://visitantiguabarbuda.com/",
    reason:
      "no reusable official MTB route-line feed was found: the tourism authority publishes the Hike 365 hiking trail guide as PDF and DOCX with walking routes in text, not cycling route lines; the Barbuda National Sites of Interest map is a PDF map JPG/PDF without GPX, KML or GeoJSON; cycling is promoted through commercial tour operators and rental shops whose GPX files are private offers with no open reuse licence; the Antigua and Barbuda Cycling Federation lists events and routes in text; HDX layers are OSM roads only; community trail sites are not official",
    sourceType:
      "visitantiguabarbuda.com publishes the Hike 365 hiking guide as PDF and DOCX and promotes cycling through commercial operators; government map pages are PDF; HDX layers are OSM roads; no official route-line files",
  },
  bb: {
    name: "Barbados Government (townplanning.gov.bb), Barbados Tourism Marketing Inc (visitbarbados.org) and the Barbados Trailway Project (Future Centre Trust)",
    url: "https://www.visitbarbados.org/barbados-cycling-and-biking",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.bb/",
    reason:
      "no reusable official MTB route-line feed was found: visitbarbados.org lists cycling and biking in text without route geometry or GPX; the Physical Development Plan Amended 2023 published by the Town and Country Planning Department is a PDF that says mountain biking trails will be explored as a future tourist attraction and shows no trail lines; the Barbados Trailway Project by the Future Centre Trust is a rail-to-trail path proposal with maps shown as page images and a PDF project brief, not an official cycling route file with an open licence; HDX layers are OSM roads only; commercial guides and community GPX sites are not official",
    sourceType:
      "visitbarbados.org describes cycling in text; the Physical Development Plan is a PDF policy document with no trail layer; the Barbados Trailway is a Future Centre Trust project with page maps and a PDF brief; HDX layers are OSM roads; no official route-line files",
  },
  km: {
    name: "Office National du Tourisme des Comores (comorostourism.com), the Agence Nationale pour la Promotion des Aires Protegees (ANAP) and the Union of the Comoros Government",
    url: "https://comorostourism.com/en/activites/randonnees",
    licence: "government-work-attribution",
    licenceUrl: "https://comorostourism.com/",
    reason:
      "no reusable official MTB route-line feed was found: the national tourism office describes hiking trails on Ngazidja, Ndzuani and Mwali in text with no route lines, GPX, KML or GeoJSON; the national parks agency (parcs-nationaux-des-comores.org) publishes park pages for Mont Ntringui and the other parks in text without route geometry or downloadable files; government pages publish no cycling or MTB route layer; HDX layers are OSM roads only; community GPX sites and private guide books are not official",
    sourceType:
      "comorostourism.com describes hiking trails in text; ANAP national park pages are text with no route files; HDX layers are OSM roads; no official route-line files",
  },
  dm: {
    name: "Dominica Government and the Forestry, Wildlife and Parks Division (waitukubulitrail.dm, forestry.gov.dm) and Discover Dominica Authority",
    url: "https://waitukubulitrail.dm/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.dominica.gov.dm/",
    reason:
      "no reusable official MTB route-line feed was found: the Waitukubuli National Trail site of the Forestry, Wildlife and Parks Division describes the 14-segment hiking trail in text and publishes segment maps as PDF only, with no GPX, KML or GeoJSON; the Government portal pages and the Forestry tourism sites list hiking segments and ecotourism sites in text; the Forestry pages describe the trail as a long-distance walking trail; Dominica has no published cycling or MTB route-line layer; HDX layers are OSM roads only; community GPX sites are not official",
    sourceType:
      "waitukubulitrail.dm and forestry.gov.dm describe the national hiking trail in text and publish segment maps as PDF; the Government portal is text; HDX layers are OSM roads; no official cycling route-line files",
  },
  tf: {
    name: "Terres australes et antarctiques francaises (TAAF, taaf.fr) and the French Polar Institute (institut-polaire.fr)",
    url: "https://taaf.fr/",
    licence: "government-work-attribution",
    licenceUrl: "https://taaf.fr/",
    reason:
      "no official MTB route-line feed was found and the territory has no resident cycling public: the TAAF administration pages describe the five districts (Crozet, Kerguelen, Saint-Paul and Amsterdam, Adelie Land, Iles Eparses) and access rules in text with no trail, cycling or route layer and no GPX, KML or GeoJSON; the French Polar Institute pages describe the subantarctic research stations in text only; the islands are scientific reserves with no roads open to mountain bikes; HDX layers are OSM roads or absent for these islands",
    sourceType:
      "taaf.fr and institut-polaire.fr describe the districts and research stations in text; no route-line files and no cycling trail layer; HDX layers are OSM data only",
  },
  gd: {
    name: "Grenada Tourism Authority (puregrenada.com), the Forestry Unit and the Government of Grenada",
    url: "https://www.puregrenada.com/product/grand-etang-national-park-forest-reserve",
    licence: "government-work-attribution",
    licenceUrl: "https://www.puregrenada.com/",
    reason:
      "no reusable official MTB route-line feed was found: the Grenada Tourism Authority describes the Grand Etang, Annandale and forest reserve hiking trails in text with no route lines or GPX; the Annandale and Grand Etang Forest Reserves Management Plan is a PDF with trail descriptions in text; the Grenada Heritage Map app shows points of interest, not route-line files; cycling and MTB routes are listed on community and commercial platforms (Bikemap, singletracks, Outdooractive) that are not official; HDX layers are OSM roads only",
    sourceType:
      "puregrenada.com describes forest trails in text; the forest reserve management plan is a PDF in text; the Heritage Map app shows points of interest; community GPX platforms are not official; HDX layers are OSM roads",
  },
  gg: {
    name: "States of Guernsey (gov.gg), Visit Guernsey (visitguernsey.com) and the Isle of Sark administration (sark.co.uk)",
    url: "https://www.gov.gg/experiences/cycling",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.gg/",
    reason:
      "no reusable official MTB route-line feed was found: the States of Guernsey walking and cycling page publishes route leaflets as PDF and links to the VisitGuernsey app and website; visitguernsey.com lists cycling routes as page descriptions with no GPX, KML or GeoJSON download; sark.co.uk describes cycling on Sark in text; the Guernsey Mountain Bike Association trail map is an association site without an open reuse licence; HDX layers are OSM roads only",
    sourceType:
      "gov.gg publishes cycling leaflets as PDF; visitguernsey.com lists cycling routes in page text with no route files; sark.co.uk is text; the GMBA trail map has no open licence; HDX layers are OSM roads",
  },
  xk: {
    name: "Kosovo Government, Peja Tourism Organisation (pejatourism.org) and the EU cross-border Accursed Mountains project (accursed-mountains.me)",
    url: "https://pejatourism.org/accursed-mountains",
    licence: "government-work-attribution",
    licenceUrl: "https://pejatourism.org/",
    reason:
      "no reusable official MTB route-line feed was found: Kosovo government and tourism pages publish no cycling or trail route-line layer; the EU cross-border Accursed Mountains project (RDA-West and Municipality of Peja with Montenegrin partners) publishes North to West and South to West biking trail GPX files on accursed-mountains.me, but the site states no open reuse licence for them; the UNDP Dragash hiking guide is a PDF with hiking KML tracks, not a cycling route layer; Trans Dinarica sells its Kosovo GPS navigation package for a fee; HDX layers are OSM roads only; community GPX sites are not official",
    sourceType:
      "Kosovo government pages publish no cycling layer; accursed-mountains.me publishes GPX files for two cross-border biking trails but states no open reuse licence; the UNDP Dragash guide is a PDF with hiking KML tracks; Trans Dinarica data is paid; HDX layers are OSM roads",
  },
  ms: {
    name: "Montserrat Government (gov.ms), Montserrat Land Info (landinfo.gov.ms) and the Montserrat Tourist Board",
    url: "https://www.gov.ms/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.ms/",
    reason:
      "no reusable official MTB route-line feed was found: Montserrat Land Info (landinfo.gov.ms) is an online mapping portal of roads, buildings, aerial photography and vegetation that produced trail and hike-route maps for the Tourist Board as printed products, with no downloadable cycling route layer, GPX, KML or GeoJSON; the Physical Development Plan is a PDF policy document with Policy RL8 for a future mountain bike trail; tourism pages describe hikes in text; HDX layers are OSM roads only; community GPX sites are not official",
    sourceType:
      "landinfo.gov.ms is a mapping portal with roads and vegetation and no cycling route layer or open download; the Physical Development Plan is a PDF in text; tourism pages are text; HDX layers are OSM roads",
  },
  mp: {
    name: "Northern Mariana Islands Government (Commonwealth), Marianas Visitors Authority (mymarianas.com) and the Department of Public Works",
    url: "https://www.mymarianas.com/things-to-do/map",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.mp/",
    reason:
      "no reusable official MTB route-line feed was found: the Marianas Visitors Authority publishes an interactive map of points of interest and hiking trails and the Hell of the Marianas event in text with no route lines or GPX; the CNMI Tourism Master Plan is a PDF in text about trails opened by residents and businesses; the CNMI 20-Year Highway Master Plan is a PDF that proposes future bike lanes and paths; the CNMI Shoreline Public Access Guide is a PDF listing pathways; HDX layers are OSM roads only; community trail sites are not official",
    sourceType:
      "mymarianas.com publishes an interactive points-of-interest map and event text; the tourism master plan and highway master plan are PDFs in text; the shoreline guide is a PDF; HDX layers are OSM roads",
  },
  kn: {
    name: "St Kitts Tourism Authority (visitstkitts.com), the Nevis Tourism Authority, the Department of Environment (environment.gov.kn) and the Government of Saint Kitts and Nevis",
    url: "https://www.visitstkitts.com/about-st-kitts/explore-st-kitts",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.kn/",
    reason:
      "no reusable official MTB route-line feed was found: the tourism authority sites describe cycling tours and bike trails in text with no route geometry or GPX; the Department of Environment publishes protected-area pages in text; the Basseterre Valley National Park Management Plan is a PDF proposing multi-use trails; the UNEP policy brief on non-motorized transport is a PDF in text; cycling routes on Bikemap and other community platforms are not official; HDX layers are OSM roads only",
    sourceType:
      "visitstkitts.com and Nevis tourism pages describe cycling in text; environment.gov.kn is text; the Basseterre Valley park plan and UNEP brief are PDFs in text; HDX layers are OSM roads; no official route-line files",
  },
  lc: {
    name: "Government of Saint Lucia (govt.lc), Saint Lucia Tourism Authority (stlucia.org) and the Pitons Management Area",
    url: "https://stlucia.org/en/discover-saint-lucia/sustainability-vision",
    licence: "government-work-attribution",
    licenceUrl: "https://www.govt.lc/",
    reason:
      "no reusable official MTB route-line feed was found: the Saint Lucia Tourism Authority site describes the Anse Mamin forest bike trails in text and links to Bike St. Lucia, a private resort operator on the Anse Chastanet estate whose trail map and trails are a commercial offer with no open reuse licence and no GPX, KML or GeoJSON; government pages publish trail access news and hiking pages in text; the Pitons Management Area Management Plan is a PDF with hiking trail descriptions; the Data.govt.lc open data portal publishes weather and administrative data with no cycling route layer found; HDX layers are OSM roads only; community GPX sites are not official",
    sourceType:
      "stlucia.org describes the Anse Mamin trails in text and links to the private commercial Bike St. Lucia operator; government pages are text; the Pitons management plan is a PDF; Data.govt.lc has no cycling route layer found; HDX layers are OSM roads",
  },
  mf: {
    name: "Collectivite de Saint-Martin and the Saint-Martin Tourist Office",
    url: "https://www.com-saint-martin.fr/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.com-saint-martin.fr/",
    reason:
      "no reusable official MTB route-line feed was found: the Collectivite de Saint-Martin and the tourist office publish visitor and hiking information in text and PDF with no cycling route-line layer, GPX, KML or GeoJSON; the territory publishes no open cycling or trail dataset; HDX layers are OSM roads only; community GPX sites are not official",
    sourceType:
      "the Collectivite and tourist office publish visitor and hiking pages in text or PDF; no cycling route-line files or open cycling dataset were found; HDX layers are OSM roads",
  },
  pm: {
    name: "Collectivite Territoriale de Saint-Pierre et Miquelon (spm-ct975.fr), the open data portal data-spm.fr and the natural heritage portal (spm-patrimoine-naturel.fr)",
    url: "https://data-spm.fr/datasets/vecteurs-geo-sentiers",
    licence: "government-work-attribution",
    licenceUrl: "https://www.spm-ct975.fr/",
    reason:
      "no reusable official cycling or MTB route-line feed was found: the Collectivite Territoriale publishes sentier pages in text and the PTIPR walking-trails plan as PDF; the open data portal data-spm.fr publishes vectors of the hiking trails (l_ptipr_l_975) from geospm.com and additional trail start and end point data, all for walking trails, with no cycling or mountain-bike route layer; the natural heritage portal publishes pedestrian trail maps as PDF or page text; HDX layers are OSM roads only",
    sourceType:
      "spm-ct975.fr publishes trail pages in text and the PTIPR plan as PDF; data-spm.fr publishes hiking-trail vectors only, with no cycling route layer; spm-patrimoine-naturel.fr publishes pedestrian trail maps as PDF; HDX layers are OSM roads",
  },
  vc: {
    name: "National Parks, Rivers and Beaches Authority (nationalparks.gov.vc), Discover SVG (discoversvg.com) and the Government of Saint Vincent and the Grenadines",
    url: "https://nationalparks.gov.vc/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.vc/",
    reason:
      "no reusable official MTB route-line feed was found: the National Parks, Rivers and Beaches Authority publishes hiking and adventure trail pages (La Soufriere Cross Country Trail, Vermont Nature Trail, Cumberland Trail, Falls of Baleine) in text with no route lines, GPX, KML or GeoJSON; a cruise brochure PDF mentions biking tours run by a private operator; Discover SVG describes bike trips in text; cycling climbs on commercial sites are not official; HDX layers are OSM roads only",
    sourceType:
      "nationalparks.gov.vc publishes hiking-trail pages in text; the cruise brochure is a PDF that names a private biking operator; discoversvg.com is text; HDX layers are OSM roads; no official route-line files",
  },
  gs: {
    name: "Government of South Georgia and the South Sandwich Islands (gov.gs), South Georgia visitor information and British Antarctic Survey (bas.ac.uk) maps",
    url: "https://www.gov.gs/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.gs/",
    reason:
      "no reusable official MTB route-line feed was found: the Government of South Georgia and the South Sandwich Islands publishes visitor management, landing-permit and biosecurity guidance in text and PDF with no cycling, mountain-bike or route-line downloads; South Georgia has no public road or waymarked cycling network, visitors move on foot or by boat under permit; British Antarctic Survey maps and the South Georgia GIS pages publish topographic and environmental layers with no cycling or trail route lines; OSM/HDX layers hold general tracks only; community GPX sites are not official",
    sourceType:
      "gov.gs publishes visitor and permit guidance in text and PDF; British Antarctic Survey publishes topographic maps and environmental layers with no cycling or trail routes; there is no public waymarked cycling network; OSM/HDX layers hold general tracks",
  },
  tt: {
    name: "Tobago House of Assembly tourism (visittobago.gov.tt), Tourism Trinidad Limited (discovertnt.com) and the Ministry of Tourism, Culture and the Arts",
    url: "https://visittobago.gov.tt/eco-adventure-nature/mountain-biking",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.tt/",
    reason:
      "no reusable official MTB route-line feed was found: visittobago.gov.tt describes mountain biking and named Tobago trails in text and links Tobago Mountain Bike Tours, a private tour operator whose trail information and GPX are commercial with no open reuse licence; Tourism Trinidad and ministry pages publish destination and event text with no GPX, KML or GeoJSON route lines; national open data and GIS portals hold boundaries, roads and administrative layers with no cycling or trail route layer found; HDX layers are OSM roads only; community GPX on Trailforks and Wikiloc is not official",
    sourceType:
      "visittobago.gov.tt describes trails in text and links a private tour operator; Tourism Trinidad and ministry pages are text; open data and GIS portals hold boundaries and roads with no cycling route layer; HDX layers are OSM roads; no official route-line files",
  },
  tc: {
    name: "Turks and Caicos Islands Government, the Turks and Caicos Data Portal (dataportal.gov.tc) and the Tourist Board",
    url: "https://dataportal.gov.tc/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.gov.tc/",
    reason:
      "no reusable official MTB route-line feed was found: the Turks and Caicos Data Portal publishes ocean, coral-reef, tourism and administrative datasets with no cycling or mountain-bike route layer found; government and tourist-board pages describe cycling on public roads and note there are no dedicated cycle lanes or trails, in text with no GPX, KML or GeoJSON; HDX layers are OSM roads only; community GPX on Trailforks and Wikiloc is not official",
    sourceType:
      "dataportal.gov.tc holds ocean, reef, tourism and administrative datasets with no cycling route layer found; government and tourist-board pages describe road cycling in text; HDX layers are OSM roads; no official route-line files",
  },
  tn: {
    name: "Office National du Tourisme Tunisien (discovertunisia.com), the National Open Data Portal (data.gov.tn), the transport open data portal (data.transport.tn) and the AGEOS OpenGeoData portal",
    url: "https://brochures.discovertunisia.com/Catalogue_ontt_circuit_a_velo/img/catalogue_circuit_a_velo.pdf",
    licence: "government-work-attribution",
    licenceUrl: "https://www.tourisme.gov.tn/",
    reason:
      "no reusable official route-line feed was found: ONTT publishes a cycling-circuit catalogue as PDF with route descriptions and turn-by-turn cue sheets but no GPX, KML or GeoJSON lines; data.gov.tn lists public datasets and Ageos OpenGeoData holds base GIS layers with no cycling or mountain-bike route layer found; the transport open data portal covers stations, lines and fares in text or tables; private cycling sites with GPX (bicyclemovement.com, bike.tn) and community GPX on Wikiloc, Komoot and Trailforks are not official; HDX layers are OSM roads only",
    sourceType:
      "ONTT publishes a cycling-circuit catalogue as PDF with cue sheets and no route files; data.gov.tn and Ageos OpenGeoData hold base layers with no cycling route layer found; data.transport.tn covers transport lines and fares; community GPX sites are not official; HDX layers are OSM roads",
  },
  sk: {
    name: "Cykloportál Slovenského cykloklubu (cykloportal.sk), Slovakia.travel (Slovak Tourist Board) and the Ministry of Transport",
    url: "https://www.slovakia.travel/en/things-to-see-and-do/cycling/top-bike-paths",
    licence: "government-work-attribution",
    licenceUrl: "https://www.slovakia.travel/",
    reason:
      "no reusable official route-line feed under an open licence was found: cykloportal.sk offers GPX per marked cycle route, but the portal is run by the Slovak Cycling Club and states the data are its property, intended for non-commercial use only, with any further use and distribution requiring its written consent, so the GPX has no open reuse licence; slovakia.travel links to those cykloportal.sk GPX files and publishes route text; regional portals such as cyklo.trnava-vuc.sk publish route statistics in text; oma.sk is community-mapped; HDX layers are OSM roads only",
    sourceType:
      "cykloportal.sk offers GPX per route under a restrictive notice (Slovak Cycling Club property, written consent required for reuse); slovakia.travel links to that portal and publishes text; regional portals are text; oma.sk is community data; HDX layers are OSM roads",
  },
  ke: {
    name: "Kenya Wildlife Service (kws.go.ke), Kenya Tourism Board (ktb.go.ke), the National Tourism Service Portal (tourkenya.go.ke) and the Kenya Roads Board map portal",
    url: "https://kws.go.ke/park/hells-gate-national-park/",
    licence: "government-work-attribution",
    licenceUrl: "https://www.tourism.go.ke/",
    reason:
      "no reusable official MTB route-line feed was found: KWS park pages confirm cycling on dust roads and two circuits in Hell's Gate National Park in text but name no lines and publish no map, GPX, KML or GeoJSON; the Kenya Tourism Board and tourkenya.go.ke publish event and destination text and an ArcGIS portal with no cycling route layer found; Kenya Roads Board maps show national roads inventory only; the WRTI biodiversity portal holds wildlife datasets; private trail sites such as Trailforks and Wikiloc are not official; HDX layers are OSM roads only",
    sourceType:
      "kws.go.ke confirms park circuits in text with no route files; ktb.go.ke and tourkenya.go.ke publish event and destination text; Kenya Roads Board maps hold road inventory; WRTI holds wildlife datasets; private trail sites are not official; HDX layers are OSM roads",
  },
  gb: {
    name: "Forestry England Recreation Routes (data.gov.uk), Forestry and Land Scotland National Forest Estate Recreation Routes (data.gov.uk), Natural Resources Wales per-forest pages, British Cycling and local authority open data pages",
    url: "https://www.data.gov.uk/dataset/forestry-england-recreation-routes",
    licence: "OGL-UK-3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    reason:
      "United Kingdom already has official open route-line feeds, and they were harvested into the parent state records: Forestry England Recreation Routes (OGL-UK-3.0, 283 cycling routes) are held in the `england` record, Forestry and Land Scotland National Forest Estate Recreation Routes (OGL-3.0, 94 mountain-bike and downhill routes) in the `scotland` record, and Natural Resources Wales per-forest pages (8 official trails) in the `wales` record; those official and parent-state trails are already published there and are not republished for these admin-1 county and district regions; no separate open route-line feed was found for the new local areas (British Cycling and local authority pages are event or destination text, and Scottish/English local trail sites are community or commercial); OSM map-only trails in the extract stay map-only, and any candidate that matches a parent record at the same name and point stays withheld",
    sourceType:
      "Forestry England Recreation Routes (OGL-UK-3.0) and Forestry and Land Scotland National Forest Estate Recreation Routes (OGL-3.0) were already harvested into the parent state records `england` and `scotland`, and Natural Resources Wales pages into `wales`; their official trails are not republished for the admin-1 regions; no separate official route-line feed was found for local areas; OSM map-only trails stay map-only unless the overlap filter finds a parent-record duplicate",
  },
  it: {
    name: "Provincia Autonoma di Bolzano — Routes-MTB (Percorsi MTB ufficiali), MASE NaturaItalia park itineraries (PERCORSO MTB / GPX), regional geoportals (Valle d'Aosta, Piemonte, Veneto, Trentino, Emilia-Romagna, Umbria) and the Italian Alpine Club (CAI)",
    url: "https://naturaitalia.mase.gov.it/public/parchi-naturali/EUAP0852/itinerari",
    licence: "government-work-attribution",
    licenceUrl: "https://naturaitalia.mase.gov.it/",
    reason:
      "no separate reusable official route-line feed was found for these Italy province admin-1 regions: the official Italian MTB route lines already harvested (Provincia Autonoma di Bolzano Routes-MTB official MTB routes, 335 official trails in the parent `nord-est` state record) and the MASE NaturaItalia park itineraries with PERCORSO MTB/GPX are held in the parent Italy state records `nord-ovest`, `nord-est`, `centro`, `sud` and `isole`, and are not republished for the province regions; regional geoportals such as Valle d'Aosta Catasto Sentieri, Emilia-Romagna Rete Escursionistica, Umbria Rete Sentieristica, Veneto Percorsi Ciclabili Panoramici, Trentino Itinerari Ciclabili and Piemonte Rete Ciclabile publish hiking-trail or road-cycle layers inside those parent state areas, not a new open MTB route-line feed for these provinces; CAI sections publish community GPX under ODbL for specific areas and are not a government source; OSM map-only candidates stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "Provincia Autonoma di Bolzano Routes-MTB official routes are in the parent `nord-est` record; MASE NaturaItalia PERCORSO MTB/GPX pages were checked; regional geoportals hold hiking or road-cycle layers in the parent state areas; CAI section GPX is community data; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  fr: {
    name: "FFC Sites VTT Hauts-de-France / Hauts-de-France open data / Pas-de-Calais PDIPR, ADT Ardennes espaces VTT-FFC / PNR Ardennes / DataGrandEst, Oise open data / Somme and Aisne tourism / FFC VTT",
    url: "https://sitesvtt.ffc.fr/localisation/hauts-de-france",
    licence: "government-work-attribution",
    licenceUrl: "https://www.data.gouv.fr/",
    reason:
      "no reusable official MTB route-line feed was found for these France department admin-1 regions: the official-first checks for the parent region records were already done — `fr-nord-pas-de-calais-hauts-de-france` (FFC Sites VTT Hauts-de-France, Hauts-de-France open data and Pas-de-Calais PDIPR: open layers cover hiking and road-cycle routes, not an MTB route-line feed), `fr-champagne-ffc-pnr` (ADT Ardennes espaces VTT-FFC, PNR Ardennes and DataGrandEst: no reusable MTB route-line feed) and `fr-picardie-oise-somme-aisne` (Oise and Somme PDIPR layers are not open data; Somme and Aisne tourism and FFC VTT publish text pages) — and those parent region records `nord-pas-de-calais`, `champagne-ardenne` and `picardie` hold no official route lines; community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; OSM map-only candidates stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "parent region checks `fr-nord-pas-de-calais-hauts-de-france`, `fr-champagne-ffc-pnr` and `fr-picardie-oise-somme-aisne` found no reusable official MTB route-line feed; parent records hold map-only trails; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  ru: {
    name: "Ministry of Natural Resources and Environment of the Russian Federation (mnr.gov.ru) OOPT tourist-route registry, FGBU Smolenskoye Poozerye National Park (old.poozerie.ru), regional open data portals and OSM/HDX road datasets",
    url: "https://mnr.gov.ru/activity/oopt_fedtourism/touristic-marsh/",
    licence: "government-work-attribution",
    licenceUrl: "https://mnr.gov.ru/",
    reason:
      "no separate reusable official MTB route-line feed was found for these Russia federal-subject regions, except Smolensk: the Ministry of Natural Resources OOPT tourist-route registry lists cycling routes (вид «Велосипедный») as text passports with description, access and safety notes, with no GPX, KML or GeoJSON route lines; the national park «Smolenskoye Poozerye» (FGBU under the Ministry of Natural Resources, old.poozerie.ru) publishes official bicycle route GPX/KML files, imported as official trails for ru-smolensk; regional open data portals (data.gov.ru and regional portals) hold base GIS layers with no cycling route layer found; the Moscow Oblast (mosregdata.ru) and Moscow (gucodd.mos.ru) cycle GPX pages cover areas outside this batch; community GPX on Wikiloc, Komoot, Trailforks, VK and Telegram groups is not official; HDX layers are OSM roads only; OSM map-only candidates stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The Ministry of Natural Resources OOPT tourist-route registry publishes cycling routes as text passports with no route files; FGBU Smolenskoye Poozerye National Park publishes official bicycle route GPX/KML files (imported for ru-smolensk); regional and federal open data portals hold base layers with no cycling route layer found; cycle GPX pages for Moscow and Moscow Oblast lie outside this batch; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}
CHECKS["ru-smolensk"] = {
  sourceId: "ru-smolensk-official-check",
  name: "FGBU Smolenskoye Poozerye National Park (old.poozerie.ru) bicycle route GPX files and the Ministry of Natural Resources OOPT tourist-route registry",
  url: "http://old.poozerie.ru/turizm/chem-zanyatsya/ekskursionnye-marshruty/velosipednye-marshruty/",
  licence: "government-work-attribution",
  licenceUrl: "http://old.poozerie.ru/",
  reason:
    "official bicycle route GPX feed found: FGBU Smolenskoye Poozerye National Park (Ministry of Natural Resources of Russia) publishes velo2020.gpx (network of cycling routes, 24.2 km with three route passports) and SapshoVelo23_2024.gpx (bicycle route around Lake Sapsho, 14 km) on its official site old.poozerie.ru; these GPX tracks are imported as official trails and the OpenStreetMap map-only fill is withheld; OSM map-only candidates for the region stay withheld",
  sourceType:
    "FGBU Smolenskoye Poozerye National Park publishes official bicycle route GPX files on old.poozerie.ru; imported as official trails; the region has no OpenStreetMap map fill",
};

const READY = REGIONS.filter((id) => existsSync(`data/biking/records/${id}.json`));

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function overlapFilter() {
  const NEWSET = new Set(REGIONS);
  const recDir = "data/biking/records";
  const geoDir = "data/biking/geometry";
  const keyFor = (t, lines) => {
    const l = lines[t.id];
    if (!Array.isArray(l) || l.length < 2) return null;
    const s = l[0];
    return `${nameKey(t.name)}|${s[1].toFixed(3)}|${s[0].toFixed(3)}`;
  };
  const oldKeys = new Set();
  for (const f of readdirSync(recDir).filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (NEWSET.has(id)) continue;
    const r = JSON.parse(readFileSync(path.join(recDir, f), "utf8"));
    const g = JSON.parse(readFileSync(path.join(geoDir, f), "utf8"));
    for (const t of r.trails ?? []) {
      const k = keyFor(t, g.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let dropped = 0;
  const byRegion = {};
  for (const id of [...REGIONS].sort()) {
    if (!existsSync(path.join(recDir, `${id}.json`))) continue;
    const rf = path.join(recDir, `${id}.json`);
    const gf = path.join(geoDir, `${id}.json`);
    const rec = JSON.parse(readFileSync(rf, "utf8"));
    const geo = JSON.parse(readFileSync(gf, "utf8"));
    geo.lines ??= {};
    const keep = [];
    let d = 0;
    for (const t of rec.trails) {
      const k = keyFor(t, geo.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        rec.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete geo.lines[t.id];
        d += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (d) {
      rec.trails = keep;
      for (const a of rec.areas) {
        a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      rec.areas = rec.areas.filter(
        (a) => a.accessKind === "official" || rec.trails.some((t) => t.parentAreaId === a.id),
      );
      const note = `Overlap filter: ${d} published trails duplicate an existing region record at the same name and point; they stay in the audit list and are not published twice.`;
      if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
      writeJson(rf, rec);
      writeJson(gf, geo);
      byRegion[id] = d;
      dropped += d;
    }
  }
  console.log(`overlap filter dropped ${dropped}${dropped ? ` (${JSON.stringify(byRegion)})` : ""}`);
}


const SMOLENSK_SOURCE_ID = "ru-smolenskoye-poozerye-velo";
const SMOLENSK_TRACKS = 9;

function parseGpxTracks(file) {
  const text = readFileSync(file, "latin1");
  const out = [];
  for (const m of text.matchAll(/<trk>[\s\S]*?<\/trk>/g)) {
    const block = m[0];
    const nameM = block.match(/<name>([\s\S]*?)<\/name>/);
    const points = [];
    for (const p of block.matchAll(/<trkpt[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"/g)) {
      const lat = Number(p[1]);
      const lon = Number(p[2]);
      const pt = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
      const last = points[points.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) points.push(pt);
    }
    out.push({ name: nameM ? nameM[1].trim() : "", points });
  }
  return out;
}
function geoDistKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dLat = t(b[1] - a[1]);
  const dLon = t(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function geoLineKm(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += geoDistKm(line[i - 1], line[i]);
  return total;
}
function simplifyRdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyRdp(pts.slice(0, idx + 1), eps);
    const right = simplifyRdp(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

function importSmolenskOfficial() {
  const regionId = "ru-smolensk";
  const recFile = "data/biking/records/" + regionId + ".json";
  const geoFile = "data/biking/geometry/" + regionId + ".json";
  if (!existsSync(recFile)) throw new Error(regionId + ": record missing; run the crawl first");
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  const sourceName = "FGBU Smolenskoye Poozerye National Park — bicycle routes (velo2020.gpx, SapshoVelo23_2024.gpx)";
  const sourceUrl = "http://old.poozerie.ru/turizm/chem-zanyatsya/ekskursionnye-marshruty/velosipednye-marshruty/";
  const licenceUrl = "http://old.poozerie.ru/";
  const sourceLine = "Source: " + sourceName + " — " + sourceUrl + " (retrieved " + DATE + ").";
  const licenceLine = "Licence: government-work-attribution — " + licenceUrl + ". FGBU Smolenskoye Poozerye, Ministry of Natural Resources of Russia.";
  sources[SMOLENSK_SOURCE_ID] = {
    name: sourceName,
    url: sourceUrl,
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl,
    attribution: "FGBU Smolenskoye Poozerye National Park, Ministry of Natural Resources of Russia",
    retrieved: DATE,
    reusable: true,
    note: "Official bicycle route GPX files on the Smolenskoye Poozerye National Park site (old.poozerie.ru): velo2020.gpx (network of cycling routes, 24.2 km with three route passports) and SapshoVelo23_2024.gpx (bicycle route around Lake Sapsho, 14 km). Retrieved " + DATE + ".",
  };
  const statusBasis =
    "FGBU Smolenskoye Poozerye National Park (Ministry of Natural Resources of Russia) publishes these bicycle routes and their GPX tracks on its official site old.poozerie.ru.";
  const accessNote =
    "Official Smolenskoye Poozerye National Park bicycle route from the park GPX track. Follow signs, park rules and the route passport. Season May to October (the Sapsho route open in the warm season).";
  const areaId = regionId + "-smolenskoye-poozerye";
  const areaName = "Smolenskoye Poozerye National Park official bicycle routes";
  const area = {
    id: areaId,
    slug: "smolenskoye-poozerye-official-bicycle-routes",
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis,
    accessNote,
    trails: 0,
    source: { name: sourceName, url: sourceUrl, tier: 3, licence: "government-work-attribution", retrieved: DATE },
    sourceLine,
    licenceLine,
  };
  const trails = [];
  const rejected = [];
  const netFile = "/tmp/velo2020.gpx";
  const sapFile = "/tmp/SapshoVelo23_2024.gpx";
  const addTrack = (id, slug, name, points, summaryName) => {
    let line = simplifyRdp(points, 0.00005);
    if (line.length < 2) line = points;
    const km = geoLineKm(line);
    if (km < 0.35) {
      rejected.push({ name, reason: "track under 0.35 km length cut" });
      return;
    }
    if (km > 60) throw new Error(regionId + ": track " + name + " length out of range: " + km);
    geo.lines[id] = line;
    trails.push({
      id,
      slug,
      name,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea: areaName,
      parentAreaId: areaId,
      routes: [],
      trailType: "mountain-bike",
      lengthKm: Number(km.toFixed(2)),
      ascentM: null,
      descentM: null,
      surface: null,
      direction: null,
      accessKind: "official",
      status: "open",
      statusBasis,
      accessNote,
      summary: summaryName + ", " + km.toFixed(1) + " km official Smolenskoye Poozerye mountain-bike route.",
      accessSourceId: SMOLENSK_SOURCE_ID,
      sourceId: SMOLENSK_SOURCE_ID,
      sourceLine,
      licenceLine,
    });
    console.log(regionId + ": official route " + name + " — " + km.toFixed(2) + " km, " + line.length + " points");
  };
  if (!existsSync(netFile)) throw new Error("missing " + netFile);
  if (!existsSync(sapFile)) throw new Error("missing " + sapFile);
  const netTracks = parseGpxTracks(netFile);
  if (netTracks.length !== SMOLENSK_TRACKS) throw new Error("unexpected track count in " + netFile + ": " + netTracks.length);
  netTracks.forEach((t, i) => {
    const n = i + 1;
    addTrack(
      regionId + "-poozerye-velo-" + n,
      "poozerye-velo-uchastok-" + n,
      "Сеть веломаршрутов Смоленского Поозерья — участок " + n,
      t.points,
      "Участок " + n + " сети веломаршрутов Смоленского Поозерья",
    );
  });
  const sap = parseGpxTracks(sapFile);
  if (sap.length !== 1) throw new Error("unexpected track count in " + sapFile + ": " + sap.length);
  addTrack(
    regionId + "-sapsho-velo",
    "tropoy-przhevalskogo-vokrug-ozera-sapsho-velo",
    "Тропой Пржевальского вокруг озера Сапшо (веломаршрут)",
    sap[0].points,
    "Тропой Пржевальского вокруг озера Сапшо (веломаршрут)",
  );
  const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
  for (const t of mapOnly) {
    rec.rejected.push({
      name: t.name,
      reason: "OpenStreetMap map-only trail withheld because the region has an official source",
    });
    delete geo.lines[t.id];
  }
  rec.rejected = rec.rejected.concat(rejected);
  rec.trails = trails;
  area.trails = trails.length;
  rec.areas = [area];
  rec.generated = DATE;
  const note = "Official harvest: " + trails.length + " routes from " + sourceName + " (" + trails.length + " added, 0 mapped trails upgraded official, " + rejected.length + " track rejected by the 0.35 km cut); " + mapOnly.length + " OpenStreetMap map-only trails withheld so the region has no map fill.";
  if (!rec.method.includes(note)) rec.method = rec.method + " " + note;
  geo.generated = DATE;
  geo.note =
    "One line per trail id. Coordinates are [lon, lat] at 5 decimals. Official Smolenskoye Poozerye bicycle routes come from the park GPX files velo2020.gpx and SapshoVelo23_2024.gpx (old.poozerie.ru), simplified to a 5-decimal line.";
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(regionId + ": official import done — " + trails.length + " official trails, map-only withheld " + mapOnly.length + ", withheld total " + rec.rejected.length);
}
const OFFICIAL_LEDGER = {
  "ru-smolensk": {
    sourceId: SMOLENSK_SOURCE_ID,
    sourceType:
      "official FGBU Smolenskoye Poozerye National Park bicycle route GPX files (velo2020.gpx, SapshoVelo23_2024.gpx) on old.poozerie.ru; no OpenStreetMap map fill",
    scope: (n) =>
      "Official Smolenskoye Poozerye National Park bicycle route GPX files cover this region with " + n + " published official route(s); all OpenStreetMap map-only fill was withheld because the region has an official source.",
  },
};

function main() {
  for (const regionId of READY) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    if (!existsSync(`data/biking/records/${regionId}.json`)) {
      throw new Error(`record not ready for ${regionId}; run the crawl first`);
    }
    if (!ledger.done.some((e) => e.id === regionId)) {
      const meta = regionMeta.get(regionId);
      ledger.failed = ledger.failed.filter((e) => e.id !== regionId);
      ledger.done.push({
        id: regionId,
        region: meta.region,
        country: meta.country,
        batch: DATE,
        finished: DATE,
      });
    }
  }

  for (const id of READY) {
    const c = CHECKS[id];
    sources[c.sourceId] = {
      name: c.name,
      url: c.url,
      tier: 3,
      licence: c.licence,
      licenceUrl: c.licenceUrl,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  importSmolenskOfficial();
  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const off = OFFICIAL_LEDGER[regionId];
    const check = off
      ? { sourceType: off.sourceType, scope: off.scope(officialCount) }
      : {
          sourceType: c.sourceType,
          scope:
            rec.trails.length === 0
              ? `${c.reason}. No map-data trails were found.`
              : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
        };
    const accessKind = off ? "official" : "map-only";
    const accessSource = off ? off.sourceId : null;
    access.regions[regionId] = {
      access: accessKind,
      source: accessSource,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = accessKind;
    entry.accessScope = check.scope;
    entry.source = accessSource;
    entry.sourceType = check.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${officialCount}, mapOnly ${mapOnly}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }

  const doneIds = new Set(ledger.done.map((e) => e.id));
  ledger.queued = ledger.queued.filter((e) => !doneIds.has(e.id));
  ledger.failed = ledger.failed.filter((e) => !doneIds.has(e.id));
  ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const sum = (key) => ledger.done.reduce((t, e) => t + (e[key] ?? 0), 0);
  ledger.counts = {
    regions: queue.regions.length,
    done: ledger.done.length,
    failed: ledger.failed.length,
    queued: ledger.queued.length,
    trails: sum("trails"),
    official: sum("official"),
    mapOnly: sum("mapOnly"),
    withheld: sum("withheld"),
    areas: sum("areas"),
    empty: ledger.done.filter((e) => (e.trails ?? 0) === 0).length,
  };
  ledger.updated = DATE;
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();

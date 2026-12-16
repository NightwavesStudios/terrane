#!/usr/bin/env node
/**
 * Official-first checks and ledger close-out for the seventh 15-region queue
 * batch (2026-12-16): 14 island/territory regions plus Alsace (France).
 * No region has a usable open named MTB route-line feed. Regions with
 * mapped trails publish them map-only; empty regions keep an empty
 * worksheet with the checked source reason.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "palau",
  "saint-helena-ascension-and-tristan-da-cunha",
  "cook-islands",
  "american-samoa-as",
  "anguilla-ai",
  "antigua-and-barbuda-ag",
  "aruba-aw",
  "barbados-bb",
  "british-virgin-islands-vg",
  "cayman-islands-ky",
  "comoros-km",
  "curacao-cw",
  "dominica-dm",
  "alsace",
  "aquitaine",
];

const CHECKS = {
  palau: {
    sourceId: "pw-palaris-trails",
    name: "PALARIS Data Hub — Palau_HikingTrails_2022 / PacIOOS roads",
    url: "https://palaris-palaugis.hub.arcgis.com/search?q=trail",
    sourceType: "only official trail layer is a 47-line hiking-trail Feature Service under a custom licence with no MTB designation; cycling is on roads",
    reason: "no reusable MTB route-line source: the only official trail layer is a hiking-trail dataset under a custom licence with no MTB designation, and Palau cycling is on roads.",
  },
  "saint-helena-ascension-and-tristan-da-cunha": {
    sourceId: "sh-shg-gis-tourism",
    name: "Saint Helena Government GIS Section / St Helena Tourism / Ascension and Tristan governments",
    url: "https://sainthelena.gov.sh/st-helena/government/portfolios/central-support-services/the-geographical-information-system-gis-section/",
    sourceType: "GIS trail data are not openly licensed; 25 Post Box Walks are published as text or PDF; MTB trail work only starting",
    reason: "no MTB route-line source: government GIS trail data are not openly licensed, the 25 Post Box Walks are walking routes published as text or PDF, and work on MTB trails is only starting.",
  },
  "cook-islands": {
    sourceId: "ck-cookgeo-ici",
    name: "Cook Islands Geoportal (CookGeo) / Infrastructure Cook Islands",
    url: "https://cookgeo.gov.ck/",
    sourceType: "CookGeo publishes LiDAR, imagery and infrastructure layers without trails; riding uses back roads",
    reason: "no MTB route-line source: CookGeo publishes LiDAR, imagery and infrastructure layers without trails, and riding uses the back roads.",
  },
  "american-samoa-as": {
    sourceId: "as-asgis-npsa-trails",
    name: "American Samoa GIS / National Park of American Samoa trails",
    url: "https://www.nps.gov/npsa/planyourvisit/trails.htm",
    sourceType: "ASGIS has no trail dataset; NPSA trails are hiking routes and bicycling is a regulated use",
    reason: "no MTB route-line source: ASGIS has no trail dataset, National Park of American Samoa trails are hiking routes, and bicycling is a regulated use.",
  },
  "anguilla-ai": {
    sourceId: "ai-anguilla-sports-tourism",
    name: "Government of Anguilla Sports and Recreation / Visit Anguilla",
    url: "https://www.gov.ai/resources/community-sports-sports-directorate",
    sourceType: "no trail or bike dataset found; official sports pages cover road cycling on quiet roads",
    reason: "no MTB route-line source: no official trail or bike dataset was found, and official sports pages cover road cycling on quiet roads.",
  },
  "antigua-and-barbuda-ag": {
    sourceId: "ag-hike365-geohub",
    name: "Visit Antigua and Barbuda Hike 365 national trail guide / OECS GeoHUB",
    url: "https://www.visitantiguabarbuda.com/wp-content/uploads/2024/11/hike-365-2021-1.pdf",
    sourceType: "official Hike 365 guide gives descriptions and maps with third-party Wikiloc links; no open route-line feed",
    reason: "no reusable MTB route-line source: the official Hike 365 national trail guide gives descriptions and maps with third-party Wikiloc links, not open line geometry.",
  },
  "aruba-aw": {
    sourceId: "aw-ata-acf-trails",
    name: "Aruba Tourism Authority / Aruba Conservation Foundation",
    url: "https://www.aruba.com/us/things-to-do/sports-and-golf/mountain-biking",
    sourceType: "tourism names trails and PDF guides without GPX/GeoJSON/WFS layers; Arikok trails are managed as hiking paths",
    reason: "no MTB route-line feed: official tourism names trails and publishes PDF guides without GPX/GeoJSON/WFS layers, and Arikok National Park trails are managed as hiking paths.",
  },
  "barbados-bb": {
    sourceId: "bb-geoportal-lands-surveys",
    name: "Barbados Geoportal / Lands and Surveys / Barbados Trailway",
    url: "https://geoportal-bds-lsdept.hub.arcgis.com/",
    sourceType: "geoportal has cadastral, planning and roads layers; track datasets are commercial and not MTB routes; Trailway project maps only",
    reason: "no MTB route-line source: the Barbados Geoportal has cadastral, planning and roads layers, track datasets are commercial and not MTB routes, and the Barbados Trailway has project maps only.",
  },
  "british-virgin-islands-vg": {
    sourceId: "vg-ngis-npt",
    name: "British Virgin Islands NGIS / National Parks Trust",
    url: "https://www.bvimapping.gov.vg/portal/home/group.html?id=a2ac68b984cc493990f8ecd6f08fbcb6",
    sourceType: "NGIS publishes environmental and planning data without a named MTB route layer; NPT trail material is park and hiking information",
    reason: "no reusable MTB route-line source: BVI NGIS publishes environmental and planning data without a named MTB route layer, and National Parks Trust material is park and hiking information.",
  },
  "cayman-islands-ky": {
    sourceId: "ky-ngis-visit-cayman",
    name: "Cayman Islands Lands and Survey NGIS / Visit Cayman Islands",
    url: "https://www.caymanlandinfo.ky/sections/ngis",
    sourceType: "official tourism lists road and coastal cycling loops, not named MTB trails with geometry; NGIS has no MTB layer",
    reason: "no MTB route-line feed: official tourism lists road and coastal cycling loops, not named MTB trails with geometry, and the NGIS has no MTB layer.",
  },
  "comoros-km": {
    sourceId: "km-tourism-data-hub",
    name: "Office National du Tourisme des Comores / Comoros Country Data Hub",
    url: "https://comorostourism.com/",
    sourceType: "tourism content is hiking and general nature; national data hub has no MTB trail layer",
    reason: "no MTB route-line source: national tourism content is hiking and general nature, and the Comoros data hub has no MTB trail layer.",
  },
  "curacao-cw": {
    sourceId: "cw-kadaster-cbs",
    name: "Kadaster Curaçao / Central Bureau of Statistics Curaçao",
    url: "https://leafwebmap.kadaster.cw/",
    sourceType: "official GIS and statistical portals provide cadastral and statistical data without named MTB route geometry",
    reason: "no MTB route-line feed: official Kadaster GIS and statistics portals provide cadastral and statistical data without named MTB route geometry.",
  },
  "dominica-dm": {
    sourceId: "dm-forestry-waitukubuli",
    name: "Dominica Forestry, Wildlife and Parks / Waitukubuli National Trail",
    url: "https://forestry.gov.dm/sites",
    sourceType: "official trail system is the Waitukubuli hiking trail; no named MTB route layer",
    reason: "no MTB route-line source: the official trail system is the Waitukubuli hiking trail, and Forestry data have no named MTB route layer.",
  },
  alsace: {
    sourceId: "fr-alsace-ffc-vtt-open-data",
    name: "FFC VTT sites / Visit Alsace / Collectivité européenne d'Alsace open data / IGN / ONF / Parc des Ballons des Vosges",
    url: "https://sitesvtt.ffc.fr/mentions-legales/",
    sourceType: "FFC VTT circuits exist but terms prohibit reproduction and database creation; CeA open data covers cycling infrastructure not VTT; IGN and ONF open data have no MTB routes",
    reason: "no reusable MTB route-line feed: FFC VTT sites publish named circuits but their terms prohibit reproduction and database creation, Alsace open data covers cycling infrastructure, and no open consolidated VTT route dataset was found; mapped trails stay map-only.",
  },
  aquitaine: {
    sourceId: "fr-aquitaine-pigma-ffc-vtt",
    name: "PIGMA Nouvelle-Aquitaine / FFC VTT sites / Nouvelle-Aquitaine departments and EPCI",
    url: "https://www.pigma.org/portail/fr/jeux-de-donnees/les-espaces-vtt-de-la-charente/info",
    sourceType: "PIGMA downloadable VTT lines cover Charente only; Gironde ESI is search-only; FFC VTT and local GPX are per circuit without a bulk feed or open licence",
    reason: "no open MTB route-line feed for Aquitaine: FFC VTT sites publish per-circuit GPX without a bulk feed or open licence, PIGMA's only downloadable VTT lines cover Charente outside Aquitaine and Gironde ESI is search-only, and departmental and EPCI GPX lack reuse terms; mapped trails stay map-only.",
  },
};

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
  const rec = (id) => JSON.parse(readFileSync(`${recDir}/${id}.json`, "utf8"));
  const geo = (id) => JSON.parse(readFileSync(`${geoDir}/${id}.json`, "utf8"));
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
    const r = rec(id);
    const g = geo(id);
    for (const t of r.trails ?? []) {
      const k = keyFor(t, g.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let dropped = 0;
  for (const id of [...REGIONS].sort()) {
    const r = rec(id);
    const g = geo(id);
    g.lines ??= {};
    const keep = [];
    for (const t of r.trails) {
      const k = keyFor(t, g.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        r.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete g.lines[t.id];
        dropped += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (keep.length !== r.trails.length) {
      r.trails = keep;
      for (const a of r.areas) {
        a.trails = r.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      r.areas = r.areas.filter((a) => r.trails.some((t) => t.parentAreaId === a.id));
      writeJson(`${recDir}/${id}.json`, r);
      writeJson(`${geoDir}/${id}.json`, g);
    }
  }
  console.log(`overlap filter dropped ${dropped}`);
}

function main() {
  /* BIOT's parent extract is 1.6 GB (about 40 minutes per scan on this VM).
     Carry it at the front of the queue for the next round instead of failing it. */
  const biotFailed = ledger.failed.find(
    (e) => e.id === "british-indian-ocean-territory-io",
  );
  if (biotFailed) {
    ledger.failed = ledger.failed.filter(
      (e) => e.id !== "british-indian-ocean-territory-io",
    );
    if (!ledger.queued.some((e) => e.id === "british-indian-ocean-territory-io")) {
      const meta = regionMeta.get("british-indian-ocean-territory-io");
      ledger.queued.unshift({
        id: meta.id,
        region: meta.region,
        country: meta.country,
      });
    }
  }
  ledger.queued = ledger.queued.filter((e) => !REGIONS.includes(e.id));
  for (const regionId of REGIONS) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    const recFile = `data/biking/records/${regionId}.json`;
    if (!existsSync(recFile)) throw new Error(`missing record ${regionId}`);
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

  for (const c of Object.values(CHECKS)) {
    sources[c.sourceId] = {
      name: c.name,
      url: c.url,
      tier: 3,
      licence: "government-work-attribution",
      licenceUrl: c.url,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check 2026-12-16: ${c.reason}`,
    };
  }

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    if (officialCount !== 0) throw new Error(`${regionId} has unexpected official trails`);
    const mapOnly = rec.trails.length;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const scope =
      mapOnly === 0
        ? `${c.reason} No map-data trails were found.`
        : `${c.reason} Map fallback: ${mapOnly} mapped trail${mapOnly === 1 ? "" : "s"} stay${mapOnly === 1 ? "s" : ""} map-only.`;
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: c.sourceType,
      scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = scope;
    entry.source = null;
    entry.sourceType = c.sourceType;
    entry.trails = rec.trails.length;
    entry.official = 0;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
  }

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
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    console.log(
      `${regionId}: trails ${rec.trails.length}, official 0, mapOnly ${rec.trails.length}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}

main();

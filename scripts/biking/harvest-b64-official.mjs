#!/usr/bin/env node
/**
 * Official-first checks for the sixty-fourth queue batch: the last 3 Israel
 * regions, 2 Palestine regions, 15 Estonia regions and 5 Ecuador provinces.
 *
 * Israel: unchanged from batch 63 — the Israel Bike Trail publishes
 * per-segment GPX/KMZ downloads with no stated reuse licence and only the
 * southern segments are open; data.gov.il has urban road/cycle-lane
 * inventory data rather than MTB trail lines; tourism and municipal pages
 * describe routes in text or link community maps; community GPX platforms
 * are not official.
 *
 * Palestine: the Mahmiyat protected-area trail pages publish JPG maps and
 * interactive maps with logo terms but no downloadable route lines or open
 * GPX; OCHA/HDX and PA MOP road layers are general roads only; the
 * Palestinian Heritage Trail is a non-government cultural hiking route;
 * community GPX platforms are not official.
 *
 * Estonia: RMK publishes GPX tracks for its long-distance hiking routes
 * without a stated open reuse licence; Visit Estonia publishes EuroVelo
 * road-cycling GPX with no open licence and no MTB trail lines; Maa-amet
 * open data covers base maps, cadastral and roads with no recreational
 * trail or cycling route layer; community GPX platforms are not official.
 *
 * Ecuador: IGM tourist cartography is JPG/PDF map sheets and the tourism
 * atlas lists mountain-biking activity without route lines; municipal open
 * data cycle-lane layers cover urban roads in Cuenca only; tourism pages
 * describe routes in text or PDF; community GPX platforms are not official.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-19";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "il-hamerkaz",
  "il-jerusalem",
  "il-tel-aviv",
  "ps-gaza-strip",
  "ps-west-bank",
  "ee-viljandi",
  "ee-parnu",
  "ee-valga",
  "ee-voru",
  "ee-ida-viru",
  "ee-polva",
  "ee-tartu",
  "ee-jogeva",
  "ee-laane",
  "ee-harju",
  "ee-laane-viru",
  "ee-saare",
  "ee-hiiu",
  "ee-rapla",
  "ee-jarva",
  "ec-esmeraldas",
  "ec-carchi",
  "ec-sucumbios",
  "ec-orellana",
  "ec-pastaza",
];

const CHECKS_BY_PREFIX = {
  il: {
    name: "Israel Bike Trail (INPA/Ministry of Tourism) and national open-data portal",
    url: "https://ibt.org.il/en/segments",
    licence: "government-work-attribution",
    licenceUrl: "https://ibt.org.il/en/segments",
    reason:
      "no reusable MTB route-line feed: the Israel Bike Trail (INPA/Ministry of Tourism national project) publishes per-segment GPX/KMZ downloads with no stated reuse licence and only the southern segments are open; the national open-data portal has urban road/cycle-lane inventory data rather than MTB trail lines; tourism and municipal pages describe routes in text or link community maps; community GPX platforms are not official",
    sourceType:
      "The Israel Bike Trail publishes per-segment GPX/KMZ downloads with no stated open reuse licence and its open segments lie in the south; data.gov.il publishes urban road and cycle-lane inventory data rather than named MTB trail lines; tourism and municipal pages describe routes in text or link community OSM maps; community GPX platforms such as Israel Hiking Map, Wikiloc and Bikemap are not official",
  },
  ps: {
    name: "Palestine protected-area trail portal (Mahmiyat) and OCHA/HDX road datasets",
    url: "https://mahmiyat.ps/en/ecotourism/3111.html",
    licence: "government-work-attribution",
    licenceUrl: "https://mahmiyat.ps/en/ecotourism/3111.html",
    reason:
      "no reusable MTB route-line feed: the Mahmiyat protected-area trail pages publish JPG maps and interactive maps with logo terms but no downloadable route lines or open GPX; OCHA/HDX and PA MOP road layers are general roads only; the Palestinian Heritage Trail is a non-government cultural hiking route; community GPX platforms are not official",
    sourceType:
      "Mahmiyat protected-area trail pages offer JPG map downloads and interactive maps with terms requiring the logo but no route-line files or open GPX; OCHA/HDX and PA MOP road layers are general road networks without a recreational trail or cycling layer; the Palestinian Heritage Trail is a non-government cultural hiking route; community GPX platforms such as Wikiloc and Bikemap are not official",
  },
  ee: {
    name: "RMK / Visit Estonia / Maa-amet mapping bodies",
    url: "https://rmk.ee/en/exploring-nature/hiking-route/perakula-aegviidu-ahijarve-812-km-2",
    licence: "government-work-attribution",
    licenceUrl: "https://rmk.ee/en/exploring-nature/hiking-route/perakula-aegviidu-ahijarve-812-km-2",
    reason:
      "no reusable MTB route-line feed: RMK publishes GPX tracks for its long-distance hiking routes without a stated open reuse licence; Visit Estonia publishes EuroVelo road-cycling GPX with no open licence and no MTB trail lines; Maa-amet open data covers base maps, cadastral and roads with no recreational trail or cycling route layer; community GPX platforms are not official",
    sourceType:
      "RMK publishes GPX tracks for its long-distance hiking routes without a stated open reuse licence; Visit Estonia publishes EuroVelo 10/13 road-cycling GPX without an open licence and these are touring roads rather than MTB trails; Maa-amet open data covers base maps, cadastral and roads with no recreational trail or cycling layer; community GPX platforms such as Trailforks, Bicycle Movement and Wikiloc are not official",
  },
  ec: {
    name: "Ecuador IGM / Ministry of Tourism and municipal open-data portals",
    url: "https://www.geoportaligm.gob.ec/portal/index.php/descargas/geoinformacion/cartografia-turistica",
    licence: "government-work-attribution",
    licenceUrl: "https://www.geoportaligm.gob.ec/portal/index.php/descargas/geoinformacion/cartografia-turistica",
    reason:
      "no reusable MTB route-line feed: IGM tourist cartography is JPG/PDF map sheets and the tourism atlas lists mountain-biking activity without route lines; municipal open data cycle-lane layers cover urban roads in Cuenca only; tourism pages describe routes in text or PDF; community GPX platforms are not official",
    sourceType:
      "IGM tourist cartography offers JPG/PDF map sheets and the Ministry of Tourism atlas lists mountain-biking activity without route geometry; Cuenca municipal open data has urban cycle-lane shapefiles for Cuenca only, outside these provinces; Ministry and municipal tourism pages describe routes in text or PDF; community GPX platforms such as Wikiloc and Bikemap are not official",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}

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

function main() {
  for (const regionId of REGIONS) {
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

  for (const c of Object.values(CHECKS)) {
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

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const check = {
      sourceType: c.sourceType,
      scope:
        rec.trails.length === 0
          ? `${c.reason}. No map-data trails were found.`
          : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
    };
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = check.scope;
    entry.source = null;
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

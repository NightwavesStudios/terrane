#!/usr/bin/env node
/**
 * Official-first checks and harvest for the eleventh queue batch: the next 25
 * admin-1 regions in queue order — Iceland's 9 regions and the first 16 Malta
 * local councils.
 *
 * Iceland: the Ferðamálastofa (Icelandic Tourist Board) open trail registry has
 * one explicit MTB route, "Mountain Biking Trail – Hallormsstaður"
 * (Fjallahjólaleið - Hallormsstaður) in Austurland / Múlaþing. Its official
 * GPX from the route detail API is published under Austurland; all map-only
 * fill in Austurland is withheld. The other 8 Iceland regions have no named
 * MTB route in the registry (its bicycle routes there are general urban or
 * mixed-use paths) and record a check.
 *
 * Malta: no reusable open MTB route-line feed exists for any council; all 16
 * councils record a check and keep OpenStreetMap map-only fill where present.
 * The overlap filter keeps existing country/region records unchanged.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-17";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "is-austurland",
  "is-su-urland",
  "is-su-urnes",
  "is-reykjavik",
  "is-hofu-borgarsv-i",
  "is-vesturland",
  "is-vestfir-ir",
  "is-nor-urland-vestra",
  "is-nor-urland-eystra",
  "mt-kalkara",
  "mt-valletta",
  "mt-sliema",
  "mt-san-giljan",
  "mt-pembroke",
  "mt-naxxar",
  "mt-san-pawl-il-bahar",
  "mt-mellie-a",
  "mt-mgarr",
  "mt-rabat",
  "mt-dingli",
  "mt-siggiewi",
  "mt-qrendi",
  "mt-zurrieq",
  "mt-birzebbuga",
  "mt-marsaxlokk",
];
const IS_SOURCE_ID = "is-ferdamalastofa-mtb";
const IS_ROUTE_ID = "0543f6ef-eb84-43a7-8b08-f557eb4c49ba";

const OFFICIAL_SOURCES = {
  [IS_SOURCE_ID]: {
    name: "Ferðamálastofa (Icelandic Tourist Board) — Trail registry / Út um allt routes (open GPX API)",
    url: "https://www.ferdamalastofa.is/en/moya/routes",
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl: "https://ferdamalastofa.is/is/troun/skraning-gonguleida",
    attribution: "Ferðamálastofa (Icelandic Tourist Board) / Út um allt",
    retrieved: DATE,
    reusable: true,
    note: "Ferðamálastofa trail registry API (https://prod.ferdamalastofa.apis.stefna.is/routes) returns 255 routes; 20 are type bike and 24 type walkandbike. The only explicit MTB route is Mountain Biking Trail – Hallormsstaður (route id 0543f6ef-eb84-43a7-8b08-f557eb4c49ba) in Austurland / Múlaþing, with GPX in the detail response. The other bicycle routes are urban or mixed-use walking/cycling paths and are not used. The registry data are open and free for reuse through the web service. Retrieved 2026-12-17.",
  },
};

const IS_CHECK = {
  name: "Ferðamálastofa trail registry / LMÍ open geodata / Reykjavík open data",
  url: "https://www.ferdamalastofa.is/en/moya/routes",
  sourceType:
    "Ferðamálastofa open route registry has one named MTB route, in Austurland; its routes here are general urban, asphalt or mixed-use walking/cycling paths, and LMÍ/Reykjavík open geodata have no MTB trail layer",
  reason:
    "no MTB route-line feed for this region: the Ferðamálastofa open registry has only one named MTB route, in Austurland, and its bicycle routes here are general urban or mixed-use paths; LMÍ and Reykjavík open geodata have no MTB trail layer",
};
const MT_CHECK = {
  name: "Malta GeoHub / Transport Malta / VisitMalta / Ambjent Malta National Trails",
  url: "https://geohub.gov.mt/",
  sourceType:
    "Malta GeoHub and Transport Malta publish on-road cycle lanes and Buskett paths under a custom licence; VisitMalta lists three cycling routes as text only; Ambjent Malta's 16 national trails are walking routes without open geometry",
  reason:
    "no reusable MTB route-line feed: official portals publish road cycle lanes or walking trails without an open MTB route layer, and VisitMalta gives cycling routes as text only",
};
const CHECKS = {};
for (const id of REGIONS.filter((r) => r.startsWith("is-") && r !== "is-austurland")) {
  CHECKS[id] = { ...IS_CHECK, sourceId: `${id}-official-check` };
}
for (const id of REGIONS.filter((r) => r.startsWith("mt-"))) {
  CHECKS[id] = { ...MT_CHECK, sourceId: `${id}-official-check` };
}

function slugify(s) {
  return (
    String(s)
      .replace(/[ðÐ]/g, "d")
      .replace(/[þÞ]/g, "th")
      .replace(/æ/g, "ae")
      .replace(/Æ/g, "AE")
      .replace(/ö/g, "o")
      .replace(/Ö/g, "O")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "trail"
  );
}
function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function distKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dl = t(b[1] - a[1]);
  const dn = t(b[0] - a[0]);
  const h =
    Math.sin(dl / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function lenKm(line) {
  let s = 0;
  for (let i = 1; i < line.length; i += 1) s += distKm(line[i - 1], line[i]);
  return s;
}
function distM(a, b) {
  return distKm(a, b) * 1000;
}
function cleanPath(points) {
  const out = [];
  for (const pt of points) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lon) > 180 ||
      Math.abs(lat) > 90 ||
      (lon === 0 && lat === 0)
    )
      continue;
    const p = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
    const last = out[out.length - 1];
    if (
      !last ||
      Math.abs(last[0] - p[0]) > 0.000005 ||
      Math.abs(last[1] - p[1]) > 0.000005
    )
      out.push(p);
  }
  return out;
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const [a, b] = [pts[0], pts[pts.length - 1]];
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
    const l = rdp(pts.slice(0, idx + 1), eps);
    const r = rdp(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}
function stitch(segments) {
  const segs = segments
    .map(cleanPath)
    .filter((l) => l.length >= 2 && lenKm(l) >= 0.003);
  if (!segs.length) return [];
  const comps = segs.map((s) => ({ pts: s.slice() }));
  let best = [];
  while (comps.length) {
    comps.sort((a, b) => lenKm(b.pts) - lenKm(a.pts));
    const cur = { pts: comps.shift().pts };
    let merged = true;
    while (merged) {
      merged = false;
      let bi = -1;
      let bd = Infinity;
      let flip = false;
      let end = "tail";
      for (let i = 0; i < comps.length; i += 1) {
        const s = comps[i].pts;
        for (const [pt, rev] of [
          [s[0], false],
          [s[s.length - 1], true],
        ]) {
          const d = distM(cur.pts[cur.pts.length - 1], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "tail";
          }
        }
        for (const [pt, rev] of [
          [s[s.length - 1], false],
          [s[0], true],
        ]) {
          const d = distM(cur.pts[0], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "head";
          }
        }
      }
      if (bi >= 0 && bd <= 60) {
        const raw = comps.splice(bi, 1)[0].pts;
        const s = flip ? raw.slice().reverse() : raw;
        if (end === "tail") cur.pts = cur.pts.concat(s.slice(1));
        else cur.pts = s.slice(0, -1).concat(cur.pts);
        merged = true;
      }
    }
    if (lenKm(cur.pts) > lenKm(best)) best = cur.pts;
  }
  if (best.length < 2) return [];
  let out = rdp(best, 0.00007);
  if (out.length < 2) out = best;
  return cleanPath(out);
}
function readFeed(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function harvestIceland() {
  const detail = readFeed("/tmp/is_mtb_route.json");
  const xml = detail?.gpx?.xml ?? "";
  const pts = [...xml.matchAll(/<trkpt[^>]*lat="([\d.-]+)"[^>]*lon="([\d.-]+)"/g)].map(
    (m) => [Number(m[2]), Number(m[1])],
  );
  if (!pts.length) throw new Error("Ferðamálastofa GPX has no track points");
  const route = {
    name: String(detail.title?.is ?? "Fjallahjólaleið - Hallormsstaður").trim(),
    titleEn: String(detail.title?.en ?? "Mountain Biking Trail – Hallormsstaður").trim(),
    segments: [pts],
    props: {
      routeId: detail.id,
      difficulty: detail.difficulty,
      duration: detail.duration,
      width: detail.path?.width,
      surface: detail.path?.surface,
      municipality: detail.location?.municipality,
      region: detail.location?.region,
      modifiedOn: String(detail.modifiedOn ?? "").slice(0, 10),
      codename: detail.codename,
    },
  };
  console.log(
    `Ferðamálastofa MTB route: ${route.name} (${route.titleEn}), ${pts.length} GPX points, ${lenKm(stitch(route.segments)).toFixed(2)} km, region ${route.props.region} / ${route.props.municipality}`,
  );
  return { route };
}

function mergeOfficial(regionId, route, sourceObj) {
  const meta = regionMeta.get(regionId);
  const recFile = path.join("data/biking/records", `${regionId}.json`);
  const geoFile = path.join("data/biking/geometry", `${regionId}.json`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  const areaId = `${regionId}-ferdamalastofa-mtb`;
  if (rec.areas.some((a) => a.id === areaId)) {
    console.log(`${regionId}/${IS_SOURCE_ID}: already merged`);
    return;
  }
  const areaName = `${meta.region} official Ferðamálastofa MTB route`;
  const accessNote =
    "Official Ferðamálastofa / Út um allt route from the Icelandic Tourist Board open GPX API. Follow signs and land rules.";
  const area = {
    id: areaId,
    slug: slugify(areaName),
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis:
      "Ferðamálastofa (Icelandic Tourist Board) publishes the trail registry with open GPX routes on its mapping portal and API; Mountain Biking Trail – Hallormsstaður is the only entry explicitly classified as a mountain-biking trail.",
    accessNote,
    trails: 0,
    source: {
      name: sourceObj.name,
      url: sourceObj.url,
      tier: sourceObj.tier,
      licence: sourceObj.licence,
      retrieved: DATE,
    },
    sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
    licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
  };
  const line = stitch(route.segments);
  const km = lenKm(line);
  if (line.length < 2 || km < 0.35 || km > 60) {
    throw new Error(`Ferðamálastofa route failed length check: ${km}`);
  }
  const base = slugify(route.name);
  let slug = base;
  let n = 1;
  const usedIds = new Set(rec.trails.map((t) => t.id));
  while (usedIds.has(`${regionId}-${slug}`)) slug = `${base}-${++n}`;
  const id = `${regionId}-${slug}`;
  const trail = {
    id,
    slug,
    name: route.name,
    kind: "trail",
    activities: ["mountain-biking"],
    parentArea: area.name,
    parentAreaId: area.id,
    routes: [],
    trailType: "mountain-bike",
    difficulty: { system: "official", value: `Ferðamálastofa ${route.props.difficulty}` },
    lengthKm: Number(km.toFixed(2)),
    ascentM: null,
    descentM: null,
    surface: null,
    direction: null,
    accessKind: "official",
    status: "open",
    statusBasis:
      `Ferðamálastofa lists this as "${route.titleEn}", a difficulty ${route.props.difficulty} mountain-bike trail of about 5 km in Hallormsstaðaskógur forest, ${route.props.municipality || "Múlaþing"} (route updated ${route.props.modifiedOn}).`,
    accessNote,
    summary:
      `${route.name}, ${km.toFixed(1)} km official Austurland mountain-bike route, Mountain Biking Trail – Hallormsstaður in Hallormsstaðaskógur forest.`.slice(
        0,
        180,
      ),
    accessSourceId: IS_SOURCE_ID,
    sourceId: IS_SOURCE_ID,
    sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (route id ${IS_ROUTE_ID}; GPX from the detail API; retrieved ${DATE}).`,
    licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
  };
  rec.areas.push(area);
  rec.trails.push(trail);
  geo.lines[id] = line;
  const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
  for (const t of mapOnly) {
    rec.rejected.push({
      name: t.name,
      reason: "OpenStreetMap map-only trail withheld because the region has an official source",
    });
    delete geo.lines[t.id];
  }
  rec.trails = rec.trails.filter((t) => t.accessKind === "official");
  rec.areas = rec.areas.filter((a) => a.id === area.id);
  for (const a of rec.areas) a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  rec.generated = DATE;
  const note = `Official harvest: 1 route from ${sourceObj.name} (GPX, ${km.toFixed(2)} km); ${mapOnly.length} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(
    `${regionId}/${IS_SOURCE_ID}: added 1 official route (${km.toFixed(2)} km), map-only withheld ${mapOnly.length}, total ${rec.trails.length}`,
  );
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
      for (const a of rec.areas) a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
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
  for (const [id, s] of Object.entries(OFFICIAL_SOURCES)) sources[id] = s;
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
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  const ice = harvestIceland();
  mergeOfficial("is-austurland", ice.route, OFFICIAL_SOURCES[IS_SOURCE_ID]);

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    let carriedSourceId = null;
    let check;
    if (regionId === "is-austurland") {
      carriedSourceId = IS_SOURCE_ID;
      check = {
        sourceType:
          "official Ferðamálastofa trail registry open GPX (Mountain Biking Trail – Hallormsstaður, Austurland); no OpenStreetMap map fill",
        scope: `Official Ferðamálastofa MTB route covers ${officialCount} published trail in Austurland; all map-only fill was withheld because the region has an official source.`,
      };
    } else {
      const c = CHECKS[regionId];
      if (!c) throw new Error(`missing check for ${regionId}`);
      check = {
        sourceType: c.sourceType,
        scope:
          rec.trails.length === 0
            ? `${c.reason}. No map-data trails were found.`
            : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
      };
    }
    const status = carriedSourceId ? "official" : "map-only";
    access.regions[regionId] = {
      access: status,
      source: carriedSourceId,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = status;
    entry.accessScope = check.scope;
    entry.source = carriedSourceId;
    entry.sourceType = check.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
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

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const official = rec.trails.filter((t) => t.accessKind === "official").length;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${official}, mapOnly ${rec.trails.length - official}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();

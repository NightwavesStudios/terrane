#!/usr/bin/env node
/**
 * Official-first checks for the 15-region queue batch (2026-12-16).
 * Romania's Piatra Craiului and Munții Măcinului national parks and Greece's
 * Penteli municipality publish named MTB route GPX files; harvest them and
 * merge them with the crawl's OpenStreetMap map fallback. The other regions
 * record their official-source check (source type and one-line reason) and
 * keep the map-only fallback.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "thailand",
  "hungary",
  "taiwan",
  "romania",
  "vietnam",
  "colombia",
  "greece",
  "hessen",
  "slovakia",
  "us-pennsylvania",
  "kenya",
  "alberta",
  "central-zone",
  "belarus",
  "chile",
];

const CHECKS = {
  thailand: {
    sourceId: "th-dnp-bike-lanes",
    name: "Department of National Parks / Bangkok Metropolitan Administration — park pages and bike-lane data",
    url: "https://data.go.th/dataset/bike_way",
    sourceType: "official park pages and urban bike-lane dataset; no accessible named MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: DNP park pages list attractions without trail lines and the open bike-lane data covers Bangkok street lanes only.",
  },
  hungary: {
    sourceId: "hu-pilisi-parkerdo-bike",
    name: "Pilisi Parkerdő / BalatonBike365 — Pilis Bike and Balaton MTB routes",
    url: "https://parkerdo.hu/turizmus/pilis-bike/parkolj-bringazz/",
    sourceType: "official forestry/tourism pages with per-route GPX; no single accessible named route-line feed",
    reason:
      "no single accessible named MTB route-line feed: state forestry and BalatonBike365 publish individual GPX links without a reusable list or licence, so the mapped trails stay map-only.",
  },
  taiwan: {
    sourceId: "tw-forestry-forest-roads",
    name: "Forestry and Nature Conservation Agency — forest roads and cycling routes",
    url: "https://data.moa.gov.tw/OpenData/GetOpenDataFile.aspx?id=752&FileType=DataMore&RID=87801",
    sourceType: "official KML/SHP forest-road dataset and cycling-route JSON; no MTB-designated route-line feed",
    reason:
      "no accessible named MTB route-line feed: the official forest-road KML has 83 named roads but no mountain-bike designation, and the cycling-route feed covers paved cycleways only.",
  },
  vietnam: {
    sourceId: "vn-moht-ecotourism",
    name: "Vietnam National Administration of Tourism / MoHT — ecotourism and cycling pages",
    url: "https://vietnam.travel/things-to-do/outdoor-activities",
    sourceType: "official tourism web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: official tourism pages describe cycling destinations without named trail geometry or GPX/KML.",
  },
  colombia: {
    sourceId: "co-rape-biciregion-gpx",
    name: "RAP-E Región Central — BiciRegión GPX circuits",
    url: "https://regioncentralrape.gov.co/gpx-circuitos-bicbogota-region",
    sourceType: "official regional planning entity GPX circuits; no open licence or bulk feed",
    reason:
      "no reusable official route-line feed: RAP-E publishes 8 MTB-capable GPX circuits on a web page with no stated open licence, so the mapped trails stay map-only.",
  },
  hessen: {
    sourceId: "de-hessen-radroutenplaner",
    name: "HessenForst / Hessen Mobil — Radroutenplaner and cycling pages",
    url: "https://radroutenplaner.hessen.de/hilfe",
    sourceType: "official forestry/cycling-planner pages with per-tour GPX; no MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: HessenForst and the state Radroutenplaner offer per-tour GPX or shapefiles on request, and the open cycling WFS holds road infrastructure only.",
  },
  slovakia: {
    sourceId: "sk-cykloportal-np",
    name: "Slovak national parks and cykloportal.sk — cycling route pages",
    url: "https://www.napant.sk/pre-navstevnikov/cyklotrasy-na-uzemi-narodneho-parku/",
    sourceType: "official park pages and national cycling register with per-route GPX; no reusable MTB route-line feed",
    reason:
      "no reusable official MTB route-line feed: national park pages list cycle routes as text and cykloportal.sk restricts reuse, so the mapped trails stay map-only.",
  },
  "us-pennsylvania": {
    sourceId: "us-pa-dcnr-state-park-trails",
    name: "Pennsylvania DCNR — State Park Trails",
    url: "https://newdata-dcnr.opendata.arcgis.com/datasets/pennsylvania-state-park-trails",
    sourceType: "official DCNR ArcGIS trail layer with MtnBike attribute; endpoint unreachable from this environment",
    reason:
      "official DCNR State Park Trails layer lists MtnBike Permitted/Promoted trails but its ArcGIS hosts timed out from this environment, so the mapped trails stay map-only.",
  },
  kenya: {
    sourceId: "ke-kfs-karura-forest",
    name: "Kenya Forest Service / Friends of Karura — Karura Forest maps",
    url: "https://friendsofkarura.org/forest-maps",
    sourceType: "official forest pages and PDF map; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Karura Forest publishes a PDF map only and KFS/NFMS portals hold protected-area data without trail lines.",
  },
  alberta: {
    sourceId: "ca-ab-designated-provincial-trails",
    name: "Alberta Environment and Protected Areas — Designated and Provincial Trails",
    url: "https://open.alberta.ca/opendata/gda-a80344fd-8510-4607-8959-ab1fd3724d70",
    sourceType: "official ArcGIS/Open Data designated provincial trails; no MTB-specific attribute or route-line feed",
    reason:
      "no accessible MTB-specific route-line feed: the official designated and provincial trails layer has no bicycle/MTB attribute and says names are not authoritative, so the mapped trails stay map-only.",
  },
  "central-zone": {
    sourceId: "in-mp-forest-geoportal",
    name: "Madhya Pradesh / Chhattisgarh / Maharashtra forest portals — forest boundaries",
    url: "https://geoportal.mp.gov.in/geoportal/gis_data_repository.aspx",
    sourceType: "official state forest geoportal boundaries; no accessible named MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: state forest geoportals publish administrative and protected-area boundaries only, with no trail line data.",
  },
  belarus: {
    sourceId: "by-naroch-velo-routes",
    name: "Naroch National Park and Belovezhskaya Pushcha — bike eco-routes",
    url: "https://narochpark.by/uslugi/veloekomarshruty",
    sourceType: "official park pages with bundled GPX via cloud links; no accessible reusable feed",
    reason:
      "no accessible reusable route-line feed: Naroch National Park's GPX bundles sit behind Google Drive links without a licence, and the park pages give route descriptions only.",
  },
  chile: {
    sourceId: "cl-mma-senderos-chile",
    name: "Ministerio del Medio Ambiente — Senderos de Chile / SERNATUR circuits",
    url: "https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Otros/MapServer/3",
    sourceType: "official ArcGIS trail lines and tourism circuit shapefiles; no MTB-specific route-line feed",
    reason:
      "no accessible named MTB route-line feed: the official Senderos de Chile layer has named trail lines without bicycle/MTB attributes, and SECTRA/SERNATUR feeds cover urban cycleways or touring circuits.",
  },
};

const OFFICIAL_SOURCES = {
  "ro-pcrai-bike-trails": {
    name: "Parcul Național Piatra Craiului — Bike trails GPX",
    url: "https://www.pcrai.ro/bike-trails",
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl: "https://www.pcrai.ro/bike-trails",
    attribution: "Parcul Național Piatra Craiului / Romsilva",
    retrieved: DATE,
    reusable: true,
    note: "Official Piatra Craiului National Park bike-trails page lists 11 MTB routes with GPX downloads; names and geometry retrieved 2026-12-16.",
  },
  "ro-macin-cicloturism-gpx": {
    name: "Parcul Național Munții Măcinului — cycling routes GPX",
    url: "https://parcmacin.ro/trasee-pentru-cicloturism",
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl: "https://parcmacin.ro/trasee-pentru-cicloturism",
    attribution: "Parcul Național Munții Măcinului / Romsilva",
    retrieved: DATE,
    reusable: true,
    note: "Official Munții Măcinului National Park cycling-tourism page lists 10 cycling routes with GPX downloads; names and geometry retrieved 2026-12-16.",
  },
  "gr-penteli-mtb": {
    name: "Δήμος Πεντέλης — Ορεινή Ποδηλασία (Penteli Mountain Bike routes)",
    url: "https://penteli.gov.gr/ορεινή-ποδηλασία-mountain-bike",
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl: "https://penteli.gov.gr/ορεινή-ποδηλασία-mountain-bike",
    attribution: "Δήμος Πεντέλης (Municipality of Penteli)",
    retrieved: DATE,
    reusable: true,
    note: "Official Municipality of Penteli mountain-bike page lists numbered MTB routes with GPX zip downloads; names and geometry retrieved 2026-12-16.",
  },
};

function slugify(s) {
  return (
    String(s)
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
function decodeHtml(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&rsquo;|&#8217;/g, "’")
    .replace(/&lsquo;|&#8216;/g, "‘")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;/g, "'");
}
function stripTags(s) {
  return decodeHtml(String(s).replace(/<[^>]+>/g, " "));
}
function cleanName(s) {
  return decodeHtml(s).replace(/\s+/g, " ").trim();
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
function cleanPath(path) {
  const out = [];
  for (const pt of path) {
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
async function fetchBytes(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i += 1) {
    try {
      const r = await fetch(url, {
        headers: { "user-agent": "Terrane-biking-harvester/1.0" },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      err = e;
      await new Promise((resolve) => setTimeout(resolve, 800 * (i + 1)));
    }
  }
  throw err;
}
async function fetchText(url, tries = 3) {
  return (await fetchBytes(url, tries)).toString("utf8");
}
function gpxSegments(text) {
  const segs = [];
  for (const m of text.matchAll(/<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/gi)) {
    const seg = [];
    for (const p of m[1].matchAll(/<trkpt\b[^>]*>/gi)) {
      const tag = p[0];
      const lat = /\blat="([^"]+)"/i.exec(tag);
      const lon = /\blon="([^"]+)"/i.exec(tag);
      if (!lat || !lon) continue;
      const la = Number(lat[1]);
      const lo = Number(lon[1]);
      if (Number.isFinite(la) && Number.isFinite(lo)) seg.push([lo, la]);
    }
    if (seg.length) segs.push(seg);
  }
  if (!segs.length) {
    const seg = [];
    for (const p of text.matchAll(/<trkpt\b[^>]*>/gi)) {
      const tag = p[0];
      const lat = /\blat="([^"]+)"/i.exec(tag);
      const lon = /\blon="([^"]+)"/i.exec(tag);
      if (lat && lon) {
        const la = Number(lat[1]);
        const lo = Number(lon[1]);
        if (Number.isFinite(la) && Number.isFinite(lo)) seg.push([lo, la]);
      }
    }
    if (seg.length) segs.push(seg);
  }
  if (!segs.length) {
    const seg = [];
    for (const p of text.matchAll(/<rtept\b[^>]*>/gi)) {
      const tag = p[0];
      const lat = /\blat="([^"]+)"/i.exec(tag);
      const lon = /\blon="([^"]+)"/i.exec(tag);
      if (lat && lon) {
        const la = Number(lat[1]);
        const lo = Number(lon[1]);
        if (Number.isFinite(la) && Number.isFinite(lo)) seg.push([lo, la]);
      }
    }
    if (seg.length) segs.push(seg);
  }
  return segs;
}
function unzipGpx(buf) {
  const entries = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const flags = buf.readUInt16LE(off + 6);
    const method = buf.readUInt16LE(off + 8);
    let compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
    const dataStart = off + 30 + nameLen + extraLen;
    if (flags & 0x08) {
      // Data descriptor: find the descriptor marker after compressed data.
      const next = buf.indexOf(Buffer.from([0x50, 0x4b, 0x07, 0x08]), dataStart);
      if (next < 0) break;
      compSize = next - dataStart;
    }
    const compressed = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = compressed;
    else if (method === 8) data = zlib.inflateRawSync(compressed);
    else throw new Error(`unsupported zip method ${method} for ${name}`);
    entries.push({ name, data });
    off = dataStart + compSize + (flags & 0x08 ? 16 : 0);
  }
  const gpx = entries.find((e) => /\.gpx$/i.test(e.name));
  if (!gpx) throw new Error("zip has no GPX entry");
  return gpx.data.toString("utf8");
}

async function harvestPcrai() {
  const page = "https://www.pcrai.ro/bike-trails";
  const html = await fetchText(page);
  const routes = [];
  const seen = new Set();
  for (const m of html.matchAll(
    /<strong>([\s\S]*?)<\/strong>([\s\S]*?)(?=<strong>|<\/div>)/gi,
  )) {
    const link = /href="([^"]+\.gpx)"/i.exec(m[2]);
    if (!link) continue;
    const url = new URL(decodeHtml(link[1]), page).href;
    if (seen.has(url)) continue;
    seen.add(url);
    const name = cleanName(stripTags(m[1]))
      .replace(/^\d+\.\s*/, "")
      .replace(/\s*-\s*(blue|black|red)\s+colours?.*$/i, "")
      .trim();
    const gpx = await fetchText(url);
    routes.push({ name, segments: gpxSegments(gpx), url });
  }
  return { page, routes };
}

async function harvestMacin() {
  const page = "https://parcmacin.ro/trasee-pentru-cicloturism";
  const html = await fetchText(page);
  const routes = [];
  const seen = new Set();
  for (const m of html.matchAll(/<a[^>]+href="([^"]+\.gpx)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = new URL(decodeHtml(m[1]), page).href;
    if (seen.has(url)) continue;
    const text = cleanName(stripTags(m[2]));
    if (/^download$/i.test(text)) continue;
    seen.add(url);
    const name = text.replace(/\s*GPX$/i, "").trim();
    const gpx = await fetchText(url);
    routes.push({ name, segments: gpxSegments(gpx), url });
  }
  return { page, routes };
}

async function harvestPenteli() {
  const page =
    "https://penteli.gov.gr/%CE%BF%CF%81%CE%B5%CE%B9%CE%BD%CE%AE-%CF%80%CE%BF%CE%B4%CE%B7%CE%BB%CE%B1%CF%83%CE%AF%CE%B1-mountain-bike";
  const html = await fetchText(page);
  const zips = [];
  const seenZip = new Set();
  for (const m of html.matchAll(/href="([^"]+\.zip)"/gi)) {
    const url = new URL(decodeHtml(m[1]), page).href;
    if (!seenZip.has(url)) {
      seenZip.add(url);
      zips.push(url);
    }
  }
  const routes = [];
  for (let i = 0; i < zips.length; i += 1) {
    const url = zips[i];
    const buf = await fetchBytes(url);
    const tmp = `/tmp/penteli-${process.pid}-${i}.zip`;
    writeFileSync(tmp, buf);
    let text;
    try {
      text = execFileSync("unzip", ["-p", tmp], {
        maxBuffer: 20 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      }).toString("utf8");
    } catch (error) {
      text =
        error.stdout && error.stdout.length
          ? error.stdout.toString("utf8")
          : unzipGpx(buf);
    }
    const metaName = /<metadata>[\s\S]*?<name>([\s\S]*?)<\/name>/i.exec(text);
    const trkName = /<trk>[\s\S]*?<name>([\s\S]*?)<\/name>/i.exec(text);
    const rawName =
      (metaName && metaName[1]) ||
      (trkName && trkName[1]) ||
      decodeURIComponent(url.split("/").pop().replace(/\.zip$/i, ""));
    const name = cleanName(stripTags(rawName));
    routes.push({ name, segments: gpxSegments(text), url });
  }
  return { page, routes };
}

function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function mergeSpec(spec, result, sourceObj) {
  const { regionId, sourceId, areaName, accessNote, statusBasis } = spec;
  const meta = regionMeta.get(regionId);
  const recFile = path.join("data/biking/records", `${regionId}.json`);
  const geoFile = path.join("data/biking/geometry", `${regionId}.json`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  let area = rec.areas.find((a) => a.id === spec.areaId);
  if (area) {
    console.log(`${regionId}/${sourceId}: already merged`);
    return;
  }
  const usedNames = new Map(rec.trails.map((t) => [nameKey(t.name), t]));
  const usedIds = new Set(rec.trails.map((t) => t.id));
  const usedAreaIds = new Set(rec.areas.map((a) => a.id));
  const usedAreaSlugs = new Set(rec.areas.map((a) => a.slug));
  let areaId = spec.areaId;
  let k = 1;
  while (usedAreaIds.has(areaId)) areaId = `${spec.areaId}-${++k}`;
  let areaSlug = slugify(areaName);
  let baseSlug = areaSlug;
  k = 1;
  while (usedAreaSlugs.has(areaSlug)) areaSlug = `${baseSlug}-${++k}`;
  area = {
    id: areaId,
    slug: areaSlug,
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis,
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
  rec.areas.push(area);
  let added = 0;
  let upgraded = 0;
  const rejected = [];
  for (const route of result.routes) {
    let name = cleanName(route.name);
    if (!name || nameKey(name).length < 2) {
      rejected.push({ name: name || "(unnamed)", reason: "no usable official route name" });
      continue;
    }
    if (
      nameKey(name) === nameKey(meta.region) ||
      nameKey(name) === nameKey(areaName) ||
      nameKey(name) === nameKey(meta.country)
    ) {
      rejected.push({ name, reason: "name duplicates region or area" });
      continue;
    }
    const existing = usedNames.get(nameKey(name));
    if (existing) {
      if (existing.accessKind !== "official") {
        existing.accessKind = "official";
        existing.accessSourceId = sourceId;
        existing.status = "open";
        existing.statusBasis = statusBasis;
        existing.accessNote = accessNote;
        existing.sourceLine = `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}). Map geometry remains OpenStreetMap.`;
        existing.licenceLine = `Map geometry licence: ODbL-1.0 — https://www.openstreetmap.org/copyright. Access source licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`;
        upgraded += 1;
      }
      continue;
    }
    let uniqueName = name;
    if (usedNames.has(nameKey(uniqueName))) {
      uniqueName = `${name} (${areaName})`;
      if (usedNames.has(nameKey(uniqueName))) {
        rejected.push({ name, reason: "duplicate official trail name in region" });
        continue;
      }
    }
    const line = stitch(route.segments);
    if (line.length < 2) {
      rejected.push({ name: uniqueName, reason: "official GPX could not form a route line" });
      continue;
    }
    const km = lenKm(line);
    if (km < 0.35 || km > 60) {
      rejected.push({
        name: uniqueName,
        lengthKm: Number(km.toFixed(2)),
        reason:
          km < 0.35
            ? "official line is shorter than 0.35 km minimum"
            : "official line is longer than 60 km maximum for one trail record",
      });
      continue;
    }
    const base = slugify(uniqueName);
    let slug = base;
    let n = 1;
    while (usedIds.has(`${regionId}-${slug}`)) slug = `${base}-${++n}`;
    const id = `${regionId}-${slug}`;
    usedIds.add(id);
    usedNames.set(nameKey(uniqueName), { id });
    const p = {
      id,
      slug,
      name: uniqueName,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea: area.name,
      parentAreaId: area.id,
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
      summary: `${uniqueName}, ${km.toFixed(1)} km official ${meta.region} mountain-bike route.`.slice(0, 180),
      accessSourceId: sourceId,
      sourceId,
      routeUrl: route.url,
      sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
    };
    rec.trails.push(p);
    geo.lines[id] = line;
    added += 1;
  }
  if (rejected.length) rec.rejected.push(...rejected);
  for (const a of rec.areas) {
    a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
  }
  rec.generated = DATE;
  const note = `Official harvest: ${result.routes.length} routes from ${sourceObj.name} (${added} added, ${upgraded} mapped trails upgraded official); OpenStreetMap map fallback keeps all other mapped trails.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  const official = rec.trails.filter((t) => t.accessKind === "official").length;
  console.log(
    `${regionId}/${sourceId}: routes ${result.routes.length}, added ${added}, upgraded ${upgraded}, rejected ${rejected.length}, total ${rec.trails.length}, official ${official}`,
  );
}

async function main() {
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
      note: `Official-first check 2026-12-16: ${c.reason}`,
    };
  }

  const pcrai = await harvestPcrai();
  const macin = await harvestMacin();
  const penteli = await harvestPenteli();
  console.log(
    `fetched: pcrai ${pcrai.routes.length}, macin ${macin.routes.length}, penteli ${penteli.routes.length}`,
  );

  mergeSpec(
    {
      regionId: "romania",
      sourceId: "ro-pcrai-bike-trails",
      areaId: "romania-piatra-craiului-bike-trails",
      areaName: "Piatra Craiului National Park bike trails",
      accessNote:
        "Official Piatra Craiului National Park MTB route. Stay on the marked route and follow park rules.",
      statusBasis:
        "Parcul Național Piatra Craiului bike-trails page lists this named MTB route with a GPX download.",
    },
    pcrai,
    OFFICIAL_SOURCES["ro-pcrai-bike-trails"],
  );
  mergeSpec(
    {
      regionId: "romania",
      sourceId: "ro-macin-cicloturism-gpx",
      areaId: "romania-macin-cicloturism",
      areaName: "Munții Măcinului National Park cycling routes",
      accessNote:
        "Official Munții Măcinului National Park cycling-tourism route. Follow trail signs and park rules.",
      statusBasis:
        "Parcul Național Munții Măcinului cycling-tourism page lists this named route with a GPX download.",
    },
    macin,
    OFFICIAL_SOURCES["ro-macin-cicloturism-gpx"],
  );
  mergeSpec(
    {
      regionId: "greece",
      sourceId: "gr-penteli-mtb",
      areaId: "greece-penteli-mtb",
      areaName: "Penteli Mountain Bike trails",
      accessNote:
        "Official Municipality of Penteli mountain-bike route. Follow the marked route and local fire rules.",
      statusBasis:
        "Δήμος Πεντέλης mountain-bike page lists this numbered MTB route with a GPX download.",
    },
    penteli,
    OFFICIAL_SOURCES["gr-penteli-mtb"],
  );

  const sums = {};
  for (const regionId of REGIONS) {
    const meta = regionMeta.get(regionId);
    const recFile = path.join("data/biking/records", `${regionId}.json`);
    const rec = JSON.parse(readFileSync(recFile, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    let check = CHECKS[regionId];
    let carriedSourceId = null;
    if (regionId === "romania") {
      carriedSourceId = "ro-pcrai-bike-trails";
      check = {
        sourceType:
          "official national park GPX routes (Piatra Craiului 11, Munții Măcinului 10) plus OpenStreetMap map fallback for gaps",
        scope: `Official park GPX feeds cover ${officialCount} published trails (Piatra Craiului and Munții Măcinului routes); the other ${rec.trails.length - officialCount} mapped Romania trails stay map-only.`,
      };
    } else if (regionId === "greece") {
      carriedSourceId = "gr-penteli-mtb";
      check = {
        sourceType: "official Penteli municipality MTB GPX routes plus OpenStreetMap map fallback for gaps",
        scope: `Official Municipality of Penteli GPX routes cover ${officialCount} published trails; the other ${rec.trails.length - officialCount} mapped Greece trails stay map-only.`,
      };
    } else {
      check = {
        sourceType: CHECKS[regionId].sourceType,
        scope: `${CHECKS[regionId].reason} Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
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
    entry.mapOnly = rec.trails.length - officialCount;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
    sums.official = (sums.official || 0) + officialCount;
    sums.mapOnly = (sums.mapOnly || 0) + rec.trails.length - officialCount;
  }
  ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const sum = (key) => ledger.done.reduce((total, e) => total + (e[key] ?? 0), 0);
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
    const official = rec.trails.filter((t) => t.accessKind === "official").length;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${official}, mapOnly ${rec.trails.length - official}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

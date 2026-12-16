#!/usr/bin/env node
/**
 * Next queued-batch check for the biking crawl: processes the next 15 queued
 * regions official-first. Thin regions are tested for an accessible named
 * route-line feed; Vestlandet has one (Kartverket Turrutebasen WFS), the other
 * 14 are recorded as processed with source type and zero trails. No map-shape
 * or point-only records are created.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));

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
function fetchText(url) {
  const out = execFileSync(
    "curl",
    ["-sS", "--http1.1", "-m", "120", "-A", "Mozilla/5.0", url],
    { maxBuffer: 200 * 1024 * 1024 },
  );
  return out.toString("utf8");
}
function tags(s, tag) {
  return [...s.matchAll(new RegExp(`<app:${tag}>([^<]*)</app:${tag}>`, "g"))].map(
    (m) => m[1],
  );
}

const defs = [
  {
    id: "chugoku",
    sourceId: "jp-chugoku-cycling",
    sourceName: "Chūgoku Governors' Council cycling panel and prefecture cycling pages",
    url: "https://pref.hiroshima.lg.jp/soshiki/78/chugoku5ken-cycling.html",
    licence: "government-work-attribution",
    attribution: "Chūgoku prefectures",
    sourceType: "official prefecture web pages and PDF cycling maps; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Daisen's MTB page has photos/map images only and the Tokuji outdoor-centre page gives course text without GPX/KML; prefecture cycling maps are road-cycling PDFs.",
  },
  {
    id: "morocco",
    sourceId: "ma-ifrane-vtt",
    sourceName: "Parc National d'Ifrane — Randonnée VTT",
    url: "https://ifrane.pnm.ma/randonnee-vtt/",
    licence: "government-work-attribution",
    attribution: "Parc National d'Ifrane (ANEF)",
    sourceType: "official park web page and topoguide PDF; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Ifrane's VTT page links images and a Google Maps pin, and the topoguide is a PDF; no GPX/KML/GeoJSON route lines.",
  },
  {
    id: "eastern-zone",
    sourceId: "in-sikkim-tourism-mtb",
    sourceName: "Government of Sikkim Tourism — mountain biking",
    url: "https://www.sikkim.gov.in/department/departmentmenudetails?url=Menu%3Dtourism-civil-aviation-department/adventure-tourism",
    licence: "government-work-attribution",
    attribution: "Government of Sikkim",
    sourceType: "official tourism web page; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Sikkim Tourism lists routes a–d as text without distances, maps or GPX/KML lines.",
  },
  {
    id: "zambia",
    sourceId: "zm-zambia-tourism-biking",
    sourceName: "Zambia Tourism Agency — Nyika National Park activities",
    url: "https://www.zambiatourism.com/activities/nyika-national-park/",
    licence: "government-work-attribution",
    attribution: "Zambia Tourism Agency",
    sourceType: "official tourism web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Nyika National Park page mentions mountain biking only, with no named trail lines or GPX.",
  },
  {
    id: "brunei-bn",
    sourceId: "bn-forestry-recreation-parks",
    sourceName: "Forestry Department Brunei — forest recreation parks",
    url: "https://www.forestry.gov.bn/SitePages/Forest%20Recreation.aspx",
    licence: "government-work-attribution",
    attribution: "Forestry Department Brunei",
    sourceType: "official forestry web page; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: the Forestry Department recreation-parks page (currently returning 404) gives park names only, with no trail lines or GPX.",
  },
  {
    id: "malaysia-my",
    sourceId: "my-tourism-malaysia-mtb",
    sourceName: "Tourism Malaysia — Mountain Biking brochure",
    url: "https://ebrochures.malaysia.travel/en/adventure-with-nature/mountain-biking",
    licence: "government-work-attribution",
    attribution: "Tourism Malaysia",
    sourceType: "official tourism brochure/web page; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: the Tourism Malaysia brochure lists 26 MTB sites, not named trails, and gives no GPX/KML/GeoJSON lines.",
  },
  {
    id: "mozambique",
    sourceId: null,
    sourceName: null,
    url: null,
    licence: null,
    attribution: null,
    sourceType: "no official trail source found; no accessible named route-line feed",
    worksheetSource: {
      id: "none-mozambique",
      name: "No official trail source — Mozambique conservation and tourism pages checked",
      url: "https://www.anac.gov.mz/parques/gorongosa",
      licence: "government-work-attribution",
      attribution: "ANAC / Parque Nacional de Maputo / Gorongosa National Park",
    },
    reason:
      "no official source: ANAC, Maputo and Gorongosa pages mention cycling or fat-bike activities but give no named trail lines or dataset.",
  },
  {
    id: "vestlandet",
    sourceId: "no-kartverket-turrutebasen",
    sourceName: "Kartverket — Turrutebasen (Sykkelrute WFS)",
    url: "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Kartverket",
    sourceType:
      "machine-readable WFS/GML (Kartverket Turrutebasen app:Sykkelrute), filtered to spesialSykkelrutetype 2 (off-road) and 3 (alpine/facility), grouped by route name",
    reason: null,
  },
  {
    id: "bahrain-bh",
    sourceId: "bh-scys-nasser-loop",
    sourceName: "Supreme Council for Youth and Sports — Nasser bin Hamad Loop",
    url: "https://scys.gov.bh/en/category-nasser-bin-hammad-pathway",
    licence: "government-work-attribution",
    attribution: "Supreme Council for Youth and Sports, Bahrain",
    sourceType: "official government web page; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: the SCYS page describes one 50 km loop but provides no GPX/KML or per-trail line data.",
  },
  {
    id: "kuwait-kw",
    sourceId: null,
    sourceName: null,
    url: null,
    licence: null,
    attribution: null,
    sourceType: "no official trail source found; no accessible named route-line feed",
    worksheetSource: {
      id: "none-kuwait",
      name: "No official trail source — Kuwait park rules page checked",
      url: "https://alshaheedpark.kw/en/about-us/rules-regulation/",
      licence: "government-work-attribution",
      attribution: "Al Shaheed Park, Kuwait",
    },
    reason:
      "no official source: no official cycling or mountain-bike trail page/dataset was found; Al Shaheed Park rules prohibit bicycles.",
  },
  {
    id: "oman-om",
    sourceId: "om-mht-mountain-activities",
    sourceName: "Ministry of Heritage and Tourism Oman — mountain activities",
    url: "https://experienceoman.om/en/things-to-do-categories/mountain-activities",
    licence: "government-work-attribution",
    attribution: "Ministry of Heritage and Tourism Oman",
    sourceType: "official tourism web page and POI spreadsheet; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: MHT's mountain-activities page has only a generic MTB paragraph, and its open-data file lists POIs, not trail lines.",
  },
  {
    id: "qatar-qa",
    sourceId: "qa-qcf-cycling-routes",
    sourceName: "Qatar Cycling and Triathlon Federation — where to ride off-road",
    url: "https://qatarcycling.org/cycling/where-to-ride-off-road",
    licence: "government-work-attribution",
    attribution: "Qatar Cycling and Triathlon Federation",
    sourceType: "official federation web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: QCF names off-road areas rather than trails, and Visit Qatar lists venues without GPX/KML lines.",
  },
  {
    id: "saudi-arabia-sa",
    sourceId: "sa-saudi-cycling-guide",
    sourceName: "Aseer Region Development Authority / Royal Commission for AlUla — cycling guides",
    url: "https://dmmo-website-asda.oss-me-central-1.aliyuncs.com//assets/outdoor-activities-guide-english.pdf",
    licence: "government-work-attribution",
    attribution: "Aseer Region Development Authority / Royal Commission for AlUla",
    sourceType: "official PDF guide and web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: the ASDA guide lists three trails with coordinates but no route lines, and AlUla pages provide no GPX/KML.",
  },
  {
    id: "peru",
    sourceId: "pe-sernanp-ciclismo",
    sourceName: "SERNANP — Ciclismo",
    url: "https://visitaareasnaturales.sernanp.gob.pe/actividad/ciclismo",
    licence: "government-work-attribution",
    attribution: "SERNANP, Peru",
    sourceType: "official protected-areas web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: SERNANP cycling pages name 2–4 routes without lines; the only CSV is Lima urban cycle lanes.",
  },
  {
    id: "newfoundland-and-labrador",
    sourceId: "ca-nl-trailway-parks",
    sourceName: "Parks Canada / NL Parks Division — cycling and T'Railway",
    url: "https://www.gov.nl.ca/tcar/home/parks/trailway",
    licence: "government-work-attribution",
    attribution: "Parks Canada / Government of Newfoundland and Labrador",
    sourceType: "official web pages and KML centreline; no accessible named MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: Gros Morne gives named routes without lines, and the T'Railway KML is one multi-use rail-trail centreline over the 60 km gate limit.",
  },
  {
    id: "rheinland-pfalz",
    sourceId: "de-rlp-landesforsten-mtb",
    sourceName: "Landesforsten Rheinland-Pfalz — Mountainbiking",
    url: "https://www.wald.rlp.de/erleben/waldbesuch/mountainbiking",
    licence: "government-work-attribution",
    attribution: "Landesforsten Rheinland-Pfalz",
    sourceType: "official state forestry web page and trail-park links; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: the official Landesforsten page lists about 15 trail parks and links out only; the state Tourenplaner could not be reached, and the 20 GPX tours are association-run rather than an official feed.",
  },
  {
    id: "sumatra",
    sourceId: "id-jadesta-mtb",
    sourceName: "Ministry of Tourism Indonesia (Jadesta/Sisparnas) — mountain-bike attractions",
    url: "https://jadesta.kemenpar.go.id/atraksi/jalur_track_mountain_bike",
    licence: "government-work-attribution",
    attribution: "Ministry of Tourism Indonesia",
    sourceType: "official tourism web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Jadesta and Sisparnas pages describe two MTB sites only and publish no route geometry or GPX.",
  },
  {
    id: "myanmar",
    sourceId: "mm-moht-ecotourism",
    sourceName: "Ministry of Hotels and Tourism Myanmar — Ecotourism",
    url: "https://tourism.gov.mm/en/ecotourism",
    licence: "government-work-attribution",
    attribution: "Ministry of Hotels and Tourism Myanmar",
    sourceType: "official tourism web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: MoHT ecotourism pages mention cycling at sites without named trails, distances or GPX lines.",
  },
  {
    id: "south-korea",
    sourceId: "kr-mois-bike-routes",
    sourceName: "Ministry of the Interior and Safety — bike.go.kr and data.go.kr bike routes",
    url: "https://www.data.go.kr/data/15149582/openapi.do",
    licence: "government-work-attribution",
    attribution: "Ministry of the Interior and Safety, South Korea",
    sourceType: "official web pages, CSV and WMS/OpenAPI listing; no accessible named MTB route-line feed without a key",
    reason:
      "no accessible named MTB route-line feed: bike.go.kr and data.go.kr list road/touring routes and the WMS/OpenAPI needs a service key; no MTB-specific named line feed was found.",
  },
  {
    id: "brandenburg",
    sourceId: "de-berlin-radrouten-gpx",
    sourceName: "Senatsverwaltung Berlin — Radrouten GPX",
    url: "https://www.berlin.de/sen/uvk/mobilitaet-und-verkehr/verkehrsplanung/radverkehr/radverkehrsnetz/radrouten/gpx/",
    licence: "government-work-attribution",
    attribution: "Senatsverwaltung für Umwelt, Verkehr und Klimaschutz Berlin",
    sourceType: "official GPX downloads for road/urban cycling routes; no MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: Berlin offers GPX downloads for 20 paved road/urban routes only, and Brandenburg pages list touring routes without official singletracks.",
  },
  {
    id: "algeria",
    sourceId: null,
    sourceName: null,
    url: null,
    licence: null,
    attribution: null,
    sourceType: "no official trail source found; no accessible named route-line feed",
    worksheetSource: {
      id: "none-algeria",
      name: "No official trail source — Algeria tourism and forest pages checked",
      url: "http://dgf.org.dz/fr/structure/parc-national-de-th%C3%A9niet-el-had",
      licence: "government-work-attribution",
      attribution: "Direction Générale des Forêts / Wilaya tourism directorates",
    },
    reason:
      "no official source: tourism directorate circuit pages and DGF park pages describe scenic or hiking itineraries only; no named MTB trail lines or dataset was found.",
  },
  {
    id: "mazowieckie",
    sourceId: "pl-mazowsze-cycling-atlas",
    sourceName: "Mazowiecka Regionalna Organizacja Turystyczna / Kampinoski Park Narodowy — cycling atlas and trails",
    url: "https://kampn.gov.pl/turystyka-rowerowa",
    licence: "government-work-attribution",
    attribution: "MROT / Kampinoski Park Narodowy",
    sourceType: "official regional cycling atlas PDF and national park web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: MROT's atlas is a PDF with touring/gravel routes, and Kampinoski PN lists 11 bike trails without GPX/KML lines.",
  },
  {
    id: "tohoku",
    sourceId: "jp-tohoku-cycling-maps",
    sourceName: "Tōhoku prefectures and MLIT — cycling maps and course databases",
    url: "https://www.pref.akita.lg.jp/pages/archive/80888",
    licence: "government-work-attribution",
    attribution: "Tōhoku prefectural governments / MLIT",
    sourceType: "official prefecture web pages, PDF maps and course databases; no accessible named MTB route-line feed",
    reason:
      "no accessible named MTB route-line feed: prefectural pages and MLIT provide road/touring maps and PDFs; no official MTB route lines or GPX feed was found.",
  },
  {
    id: "slovenia",
    sourceId: "si-slovenia-outdoor-mtb",
    sourceName: "Slovenia Outdoor (Aktivna Slovenija GIZ / Slovenian Tourist Board) — mountain biking",
    url: "https://slovenia-outdoor.com/en/experiences/cycling/mountain-biking",
    licence: "government-work-attribution",
    attribution: "Slovenia Outdoor / Slovenian Tourist Board",
    sourceType: "official-promoted platform web pages and booking links; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Slovenia Outdoor's MTB page links booking experiences and map-detail URLs that return no route data; no GPX/KML route-line feed was accessible.",
  },
  {
    id: "kyushu",
    sourceId: "jp-kyushu-oita-mtb",
    sourceName: "Cycling OITA — mountain-bike pages",
    url: "https://cycling-oita.jp/",
    licence: "government-work-attribution",
    attribution: "Cycling OITA / Oita Prefecture",
    sourceType: "official prefecture/tourism web pages; no accessible named route-line feed",
    reason:
      "no accessible named route-line feed: Cycling OITA lists 4 MTB trails as text without distances, maps or GPX/KML lines.",
  },
];

const byId = new Map(queue.regions.map((r) => [r.id, r]));
const results = {};

/* ── Vestlandet: fetch WFS off-road routes ───────────────────────────────── */
const vest = defs.find((d) => d.id === "vestlandet");
const metaVest = byId.get("vestlandet");
const wfsBase = "https://wfs.geonorge.no/skwms1/wfs.turogfriluftsruter";
const wfsUrl = (start) =>
  `${wfsBase}?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Sykkelrute&bbox=2.33,57.63,9.37,65.12,EPSG:4326&startIndex=${start}&count=1000`;

const groups = new Map();
let rawCount = 0;
let offroadCount = 0;
for (let start = 0; start < 5000; start += 1000) {
  const text = fetchText(wfsUrl(start)).replace(/\r/g, "");
  const feats = [
    ...text.matchAll(/<app:Sykkelrute\s+[^>]*>([\s\S]*?)<\/app:Sykkelrute>/g),
  ].map((m) => m[1]);
  if (!feats.length) break;
  rawCount += feats.length;
  for (const s of feats) {
    const types = tags(s, "spesialSykkelrutetype");
    if (!types.some((x) => x === "2" || x === "3")) continue;
    offroadCount += 1;
    const name = (tags(s, "rutenavn")[0] || "").trim();
    const pm = s.match(/<gml:posList[^>]*>([^<]+)<\/gml:posList>/);
    if (!name || !pm) continue;
    const nums = pm[1].trim().split(/\s+/).map(Number);
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      // GML for urn:ogc:def:crs:EPSG::4258 is lat lon.
      pts.push([nums[i + 1], nums[i]]);
    }
    if (!groups.has(name)) {
      groups.set(name, {
        name,
        props: {
          name,
          type: types.find((x) => x === "2" || x === "3"),
          number: tags(s, "rutenummer")[0] || "",
          maintainer: tags(s, "vedlikeholdsansvarlig")[0] || "",
          grading: tags(s, "gradering")[0] || "",
          info: tags(s, "ruteinformasjon")[0] || "",
        },
        segments: [],
      });
    }
    groups.get(name).segments.push(pts);
  }
  if (feats.length < 1000) break;
}

const sourceVest = {
  name: vest.sourceName,
  url: vest.url,
  tier: 3,
  licence: vest.licence,
  licenceUrl: vest.licenceUrl,
  attribution: vest.attribution,
  retrieved: DATE,
  reusable: true,
  note: "Turrutebasen machine-readable WFS (app:Sykkelrute). Bbox set to the queue region Vestlandet; filtered to spesialSykkelrutetype 2 (cycling off maintained road/path) and 3 (alpine/facility) and grouped by route name. Fetched 2026-12-16.",
};
sources[vest.sourceId] = sourceVest;

const areaVest = {
  id: "vestlandet-official-trails",
  slug: slugify("Kartverket Turrutebasen off-road cycling routes"),
  name: "Kartverket Turrutebasen off-road cycling routes",
  kind: "riding-area",
  activities: ["mountain-biking"],
  accessKind: "official",
  status: "open",
  statusBasis:
    "Kartverket Turrutebasen WFS marks these routes with spesialSykkelrutetype 2 (cycling off maintained road/path) or 3 (alpine/facility cycling).",
  accessNote:
    "Official Norwegian off-road cycle routes from Kartverket Turrutebasen. Follow signs, land rules and seasonal closures.",
  trails: 0,
  source: {
    name: sourceVest.name,
    url: sourceVest.url,
    tier: sourceVest.tier,
    licence: sourceVest.licence,
    retrieved: DATE,
  },
  sourceLine: `Source: ${sourceVest.name} — ${sourceVest.url} (retrieved ${DATE}).`,
  licenceLine: `Licence: ${sourceVest.licence} — ${sourceVest.licenceUrl}. ${sourceVest.attribution}.`,
};

const vestTrails = [];
const vestLines = {};
const vestRejected = [];
const seenSlugs = new Set();
for (const [, g] of [...groups.entries()].sort((a, b) =>
  a[0].localeCompare(b[0]),
)) {
  const line = stitch(g.segments);
  const km = lenKm(line);
  if (line.length < 2 || km < 0.35 || km > 60) {
    vestRejected.push({
      name: g.name,
      lengthKm: Number(km.toFixed(2)),
      reason:
        line.length < 2
          ? "official geometry could not be joined into a route line"
          : km < 0.35
            ? "official line is shorter than 0.35 km minimum"
            : "official line is longer than 60 km maximum for one trail record",
    });
    continue;
  }
  let slug = slugify(g.name);
  let k = 1;
  const base = slug;
  while (seenSlugs.has(slug)) slug = `${base}-${++k}`;
  seenSlugs.add(slug);
  const id = `vestlandet-${slug}`;
  const p = g.props;
  const typeText =
    p.type === "3"
      ? "spesialSykkelrutetype 3 (cycling in an alpine or other facilitated facility)"
      : "spesialSykkelrutetype 2 (cycling off maintained road or path)";
  const trail = {
    id,
    slug,
    name: g.name,
    kind: "trail",
    activities: ["mountain-biking"],
    parentArea: areaVest.name,
    parentAreaId: areaVest.id,
    routes: [],
    trailType: "mountain-bike",
    lengthKm: Number(km.toFixed(2)),
    ascentM: null,
    descentM: null,
    surface: null,
    direction: null,
    accessKind: "official",
    status: "open",
    statusBasis: `Kartverket Turrutebasen WFS records this route as ${typeText}${p.maintainer ? `, maintained by ${p.maintainer}` : ""}${p.number ? `, route no. ${p.number}` : ""}.`,
    accessNote:
      "Official Norwegian off-road cycle route from Kartverket Turrutebasen. Follow signs, land rules and seasonal closures.",
    summary: `${g.name}, ${km.toFixed(1)} km official Norway off-road cycle route${p.grading ? `, grade ${p.grading}` : ""}.`.slice(
      0,
      180,
    ),
    accessSourceId: vest.sourceId,
    sourceLine: `Source: ${sourceVest.name} — ${sourceVest.url} (retrieved ${DATE}).`,
    licenceLine: `Licence: ${sourceVest.licence} — ${sourceVest.licenceUrl}. ${sourceVest.attribution}.`,
  };
  vestTrails.push(trail);
  vestLines[id] = line;
}
areaVest.trails = vestTrails.length;

const sheetVest = {
  regionId: "vestlandet",
  region: metaVest.region,
  country: metaVest.country,
  generated: DATE,
  bbox: metaVest.bbox,
  method: `Official harvest: ${vest.sourceType}. One record per named route; source geometry joined into one route line and simplified to 5 decimal degrees.`,
  source: {
    id: vest.sourceId,
    name: sourceVest.name,
    url: sourceVest.url,
    licence: sourceVest.licence,
    tier: sourceVest.tier,
    retrieved: DATE,
  },
  areas: [areaVest],
  trails: vestTrails,
  rejected: vestRejected,
};
writeFileSync(
  "data/biking/records/vestlandet.json",
  `${JSON.stringify(sheetVest, null, 1)}\n`,
);
writeFileSync(
  "data/biking/geometry/vestlandet.json",
  `${JSON.stringify(
    {
      regionId: "vestlandet",
      generated: DATE,
      precision: 5,
      note: "One line per trail id. Coordinates are [lon, lat] at 5 decimals from the Kartverket Turrutebasen WFS geometry.",
      lines: vestLines,
    },
    null,
    1,
  )}\n`,
);
writeFileSync(
  "data/biking/curation/vestlandet.json",
  `${JSON.stringify(
    {
      regionId: "vestlandet",
      note: `Official-source harvest: ${vest.sourceType}. All published trails carry official access and source/licence lines.`,
      method: sheetVest.method,
    },
    null,
    1,
  )}\n`,
);
results.vestlandet = {
  trails: vestTrails.length,
  withheld: vestRejected.length,
  areas: 1,
  official: vestTrails.length,
  mapOnly: 0,
  sourceId: vest.sourceId,
  sourceType: vest.sourceType,
};
console.log(
  `vestlandet raw ${rawCount} offroad features ${offroadCount} groups ${groups.size} published ${vestTrails.length} rejected ${vestRejected.length}`,
);

/* ── other 14 regions: zero trails, source type and reason recorded ──────── */
for (const def of defs) {
  if (def.id === "vestlandet") continue;
  const meta = byId.get(def.id);
  if (!meta) throw new Error(`missing queue region ${def.id}`);
  if (def.sourceId) {
    sources[def.sourceId] = {
      name: def.sourceName,
      url: def.url,
      tier: 3,
      licence: def.licence,
      licenceUrl: def.url,
      attribution: def.attribution,
      retrieved: DATE,
      reusable: true,
      note: `Official source listed in reports/biking-official-sources.md. Checked 2026-12-16: ${def.reason}`,
    };
  }
  if (!def.sourceId && def.worksheetSource) {
    const ws = def.worksheetSource;
    sources[ws.id] = {
      name: ws.name,
      url: ws.url,
      tier: 1,
      licence: ws.licence,
      licenceUrl: ws.url,
      attribution: ws.attribution,
      retrieved: DATE,
      reusable: true,
      note: `Checked page for a region with no official trail source: ${def.reason}`,
    };
  }
  const sourceRef = def.sourceId
    ? {
        id: def.sourceId,
        name: def.sourceName,
        url: def.url,
        licence: def.licence,
        tier: 3,
        retrieved: DATE,
      }
    : {
        id: def.worksheetSource.id,
        name: def.worksheetSource.name,
        url: def.worksheetSource.url,
        licence: def.worksheetSource.licence,
        tier: 1,
        retrieved: DATE,
      };
  const method = `Official-source check: ${def.sourceType}. ${def.reason}`;
  writeFileSync(
    `data/biking/records/${def.id}.json`,
    `${JSON.stringify(
      {
        regionId: def.id,
        region: meta.region,
        country: meta.country,
        generated: DATE,
        bbox: meta.bbox,
        method,
        source: sourceRef,
        areas: [],
        trails: [],
        rejected: [],
      },
      null,
      1,
    )}\n`,
  );
  writeFileSync(
    `data/biking/geometry/${def.id}.json`,
    `${JSON.stringify(
      {
        regionId: def.id,
        generated: DATE,
        precision: 5,
        note: "No accessible named route-line feed harvested for this region in this pass; no map-shape or point-only records added.",
        lines: {},
      },
      null,
      1,
    )}\n`,
  );
  writeFileSync(
    `data/biking/curation/${def.id}.json`,
    `${JSON.stringify(
      { regionId: def.id, note: method, method },
      null,
      1,
    )}\n`,
  );
  results[def.id] = {
    trails: 0,
    withheld: 0,
    areas: 0,
    official: 0,
    mapOnly: 0,
    sourceId: def.sourceId,
    sourceType: def.sourceType,
    reason: def.reason,
  };
}

/* ── access + ledger entries for all 15 regions ─────────────────────────── */
for (const def of defs) {
  const meta = byId.get(def.id);
  const res = results[def.id];
  const scope =
    res.trails > 0
      ? `${sources[def.sourceId].note} Harvested ${res.trails} official routes with name and route line.`
      : `${def.reason} No map-data shapes or point-only records were added.`;
  access.regions[def.id] = {
    access: def.sourceId ? "official" : "map-only",
    source: def.sourceId,
    sourceType: res.sourceType,
    scope,
  };
  const entry = {
    id: def.id,
    region: meta.region,
    country: meta.country,
    extract: meta.extract,
    bbox: meta.bbox,
    batch: DATE,
    finished: DATE,
    access: def.sourceId ? "official" : "map-only",
    accessScope: scope,
    source: def.sourceId,
    sourceType: res.sourceType,
    trails: res.trails,
    official: res.official,
    mapOnly: res.mapOnly,
    withheld: res.withheld,
    areas: res.areas,
    note: scope,
  };
  const idx = ledger.done.findIndex((e) => e.id === def.id);
  if (idx >= 0) ledger.done[idx] = entry;
  else ledger.done.push(entry);
  console.log(
    `${def.id}: ${res.trails} trails (${res.official} official), withheld ${res.withheld}`,
  );
}
const ids = new Set(defs.map((d) => d.id));
ledger.queued = ledger.queued.filter((e) => !ids.has(e.id));
ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
const sum = (key) => ledger.done.reduce((total, entry) => total + (entry[key] ?? 0), 0);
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

writeFileSync("data/biking/sources.json", `${JSON.stringify(sources, null, 1)}\n`);
writeFileSync(
  "data/biking/crawl/access.json",
  `${JSON.stringify(access, null, 1)}\n`,
);
writeFileSync(
  "data/biking/crawl/ledger.json",
  `${JSON.stringify(ledger, null, 1)}\n`,
);
console.log("RESULTS", JSON.stringify(results, null, 1));
console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));

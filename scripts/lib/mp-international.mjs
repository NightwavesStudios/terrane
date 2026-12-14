/**
 * Directory facts for the Mountain Project International branch.
 *
 * The public area page is read for directory fields only: name, point,
 * breadcrumb and the child areas it lists. A route, grade, description,
 * photograph or topo is never read or stored. The page does not expose an
 * area-type field, so the row kind is derived from the child list and the
 * name, and the derivation is recorded as such.
 */

import { normalizedName } from "./climbing-hierarchy.mjs";

/** The seven Mountain Project continent roots, by directory id. */
export const CONTINENT_IDS = {
  "106660030": "Europe",
  "106661469": "North America",
  "106661515": "Asia",
  "106661603": "South America",
  "106135596": "Africa",
  "107833406": "Oceania",
  "113864722": "Antarctica",
};

export const CONTINENT_NAMES = new Set(Object.values(CONTINENT_IDS));

export const MP_FIELDS = [
  "id",
  "name",
  "slug",
  "lat",
  "lon",
  "country",
  "region",
  "parentId",
  "level",
  "areaType",
];

function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function plainText(value) {
  return decodeEntities(String(value).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** The BreadcrumbList ancestors, root first, without "All Locations". */
export function breadcrumbs(html) {
  for (const match of String(html).matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )) {
    let data;
    try {
      data = JSON.parse(match[1]);
    } catch {
      continue;
    }
    if (data?.["@type"] !== "BreadcrumbList") continue;
    return (data.itemListElement ?? [])
      .slice()
      .sort((left, right) => (left.position ?? 0) - (right.position ?? 0))
      .map((item) => {
        const id = /\/area\/(\d+)(?:\/|$)/.exec(String(item.item ?? ""))?.[1] ?? null;
        return { id, name: plainText(item.name ?? "") };
      })
      .filter((item) => item.name && item.name !== "All Locations");
  }
  return [];
}

/** The page's own name, without the hidden "Climbing" label. */
export function areaName(html) {
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(String(html));
  if (heading) {
    const beforeSpan = heading[1].split(/<span/i)[0];
    const name = plainText(beforeSpan);
    if (name) return name;
  }
  const title = /<title>\s*Climbing in ([\s\S]*?)<\/title>/i.exec(String(html));
  return title ? plainText(title[1].split(",")[0]) : null;
}

/** The exact point the directory page publishes for the area. */
export function areaCoordinate(html) {
  const google = /maps\.google\.com\/maps\?q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(
    String(html),
  );
  if (google) return { lat: Number(google[1]), lon: Number(google[2]) };
  /* The map preview names the point as lon,lat in its static-image URL. */
  const mapbox = /\/static\/(-?\d+\.\d+),(-?\d+\.\d+),/.exec(String(html));
  if (mapbox) return { lat: Number(mapbox[2]), lon: Number(mapbox[1]) };
  return null;
}

/** Child areas listed under the page's "Areas in …" heading. */
export function childAreas(html) {
  const source = String(html);
  const heading = source.search(/<h3>\s*Areas in/i);
  if (heading < 0) return [];
  /* The child list sits in the left navigation. Stop at the first route row so
     a route's breadcrumb cannot be mistaken for a child area. */
  const routeRow = source.indexOf('class="route-row', heading);
  const block = source.slice(heading, routeRow > heading ? routeRow : undefined);
  const children = new Map();
  for (const match of block.matchAll(
    /<div class="lef-nav-row">\s*<a href="https:\/\/www\.mountainproject\.com\/area\/(\d+)\/([a-z0-9-]+)">([\s\S]*?)<\/a>/g,
  )) {
    children.set(match[1], {
      id: match[1],
      slug: match[2],
      name: plainText(match[3]),
    });
  }
  return [...children.values()];
}

/**
 * How far the area sits below its continent. A continent is 0, a country is
 * 1, and a climbing area under a country is 2 or more.
 */
export function areaLevel(id, ancestors) {
  if (CONTINENT_IDS[String(id)]) return 0;
  const index = ancestors.findIndex((item) => CONTINENT_IDS[String(item.id ?? "")]);
  if (index < 0) return null;
  return ancestors.length - index;
}

/**
 * Read one area page into directory facts.
 *
 * `slug` is the directory slug from the sitemap, so the stored URL matches the
 * published page even when the page's own canonical link differs.
 */
export function parseAreaPage(html, { id, slug }) {
  const ancestors = breadcrumbs(html);
  const coordinate = areaCoordinate(html);
  const children = childAreas(html);
  const level = areaLevel(id, ancestors);
  const continentIndex = ancestors.findIndex((item) =>
    CONTINENT_IDS[String(item.id ?? "")],
  );
  const afterContinent =
    continentIndex >= 0 ? ancestors.slice(continentIndex + 1) : [];
  const areaType = children.length
    ? "area"
    : /boulder/i.test(areaName(html) ?? "")
      ? "boulder_area"
      : "crag";
  return {
    id: String(id),
    name: areaName(html),
    slug,
    lat: coordinate?.lat ?? null,
    lon: coordinate?.lon ?? null,
    country: afterContinent[0]?.name ?? null,
    region: ancestors.map((item) => item.name).join(" › "),
    parentId: ancestors.at(-1)?.id ?? null,
    level,
    areaType,
    children,
  };
}

/**
 * True when the directory row is a container: a level 1 or level 2 area (a
 * country or a region, which is an area because it lists children), or a name
 * that is its own country. A container is a place page, never a climbing
 * point; its children keep their own points. A level 2 crag such as Montserrat
 * lists no children, so it is a crag and keeps its pin.
 */
export function isContainerArea(area) {
  const level = Number(area?.level);
  if (Number.isInteger(level) && level >= 1 && level <= 2 && area?.areaType === "area") {
    return true;
  }
  const name = normalizedName(area?.name);
  const country = normalizedName(area?.country);
  return Boolean(name && country && name === country);
}

/** A new catalogue row in the committed 18-field climbing format. */
export function rowForArea(area) {
  if (!area.name || !Number.isFinite(area.lat) || !Number.isFinite(area.lon)) {
    return null;
  }
  const container = isContainerArea(area);
  const kind =
    area.areaType === "boulder_area"
      ? "b"
      : area.areaType === "crag"
        ? "c"
        : "a";
  return [
    area.name,
    String(area.id),
    area.country ?? "",
    area.region ?? "",
    area.lat,
    area.lon,
    kind,
    null,
    [],
    [],
    3,
    null,
    0,
    `https://www.mountainproject.com/area/${area.id}`,
    1,
    String(area.id),
    container ? "region" : area.areaType,
    container ? 0 : 1,
  ];
}

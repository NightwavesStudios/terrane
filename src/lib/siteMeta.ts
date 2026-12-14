/**
 * The title, description, canonical URL and social tags for one page.
 *
 * Every value here comes from the record the page shows. Nothing is typed by
 * hand: a count comes from a generated catalogue figure, a coordinate from the
 * record, a country and region from the source. This module holds no DOM code,
 * so the sitemap script and the tests can call it in Node.
 *
 * A place title ends with its coordinate. The source publishes places that
 * share a name, a kind and a region (`South Face — Crag, Nevada` appears three
 * times), so the point is the published fact that keeps two pages apart.
 */

import { CLIMBING_CATALOGUE_COUNTS } from "../data/climbingCatalogueCounts";
import { SURF_BREAK_COUNT, SURF_REGION } from "./surfing";

/** The public host. The sitemap and every canonical URL use it. */
export const SITE_ORIGIN = "https://terrane-r2d2.vercel.app";

export const SITE_NAME = "Terrane";

/** The site's own icon, used when a page has no source photograph. */
export const DEFAULT_SOCIAL_IMAGE = "/icon-180.png";

export const DEFAULT_DESCRIPTION =
  "A sourced catalogue of climbing places: crags, via ferrata routes and alpine objectives, each with its own source page.";

/** Longer than this and a search result cuts the description. */
const DESCRIPTION_LIMIT = 155;

export interface PageMeta {
  /** The document title, without the site suffix. */
  title: string;
  description: string;
  /** The canonical path on this site, starting with a slash. */
  path: string;
  /** An absolute or root-relative image for a shared link. */
  image?: string | null;
  /** True for account, moderation and error pages: never listed, never indexed. */
  private?: boolean;
  /** JSON-LD for the facts the page publishes, or null. */
  structuredData?: Record<string, unknown> | null;
}

/** A path as an absolute URL on the real host. */
export function absoluteUrl(pathname: string): string {
  if (/^https?:\/\//.test(pathname)) return pathname;
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${SITE_ORIGIN}${path}`;
}

/** Keep a description short and on one line. */
export function shortText(value: string, limit = DESCRIPTION_LIMIT): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > 40 ? cut.slice(0, space) : cut).replace(/[,;:.]$/, "")}…`;
}

/** A sentence fragment joined without a doubled comma or an empty part. */
function joinParts(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((part): part is string => Boolean(part && part.trim())).join(", ");
}

/** `37.7456, -119.5936`. The page shows five places; a title keeps four. */
export function coordinateLabel(
  lat: number | null,
  lon: number | null,
): string | null {
  if (lat === null || lon === null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat === 0 && lon === 0) return null;
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

export type ClimbingPlaceKind = "area" | "crag" | "boulder_area";

const PLACE_KIND_LABELS: Record<ClimbingPlaceKind, string> = {
  area: "Area",
  crag: "Crag",
  boulder_area: "Bouldering area",
};

/** The fields a climbing place page needs for its title and description. */
export interface ClimbingPlaceMetaInput {
  slug: string;
  name: string;
  kind: ClimbingPlaceKind | string;
  country: string;
  region: string;
  lat: number | null;
  lon: number | null;
  /** Names of the published parent areas, nearest last. */
  trail?: readonly string[];
  /** Published style labels, for example `Trad` and `Sport`. */
  styles?: readonly string[];
  /** The page's own source photograph, when one exists. */
  image?: string | null;
}

/**
 * Where the place is, from the published hierarchy first: a section sits under
 * its crag, and that name places it better than its state does.
 */
export function placeLocality(input: {
  country: string;
  region: string;
  trail?: readonly string[];
}): string {
  const trail = input.trail ?? [];
  if (trail.length) {
    const place = trail.slice(-2).join(", ");
    return place === input.country && !input.region
      ? place
      : joinParts([place, input.region && input.region !== place ? input.region : null, input.country]);
  }
  return joinParts([input.region, input.country]);
}

/**
 * A climbing place page. The title names the place, its climbing type and its
 * published location, then its point. The description states the same facts in
 * one short sentence.
 */
export function climbingPlaceMeta(input: ClimbingPlaceMetaInput): PageMeta {
  const kind =
    PLACE_KIND_LABELS[input.kind as ClimbingPlaceKind] ??
    input.kind.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
  const locality = placeLocality(input);
  const point = coordinateLabel(input.lat, input.lon);
  const title = joinParts([`${input.name} — ${kind}`, locality]) + (point ? ` (${point})` : "");
  const styles = (input.styles ?? []).filter(Boolean);
  const description = shortText(
    [
      `${input.name} is a ${kind.toLowerCase()} in ${locality}.`,
      styles.length ? `${styles.join(", ")} is recorded here.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  );

  const structuredData: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: input.name,
    url: absoluteUrl(`/places/${input.slug}`),
    additionalType: kind,
    address: {
      "@type": "PostalAddress",
      addressCountry: input.country,
      ...(input.region ? { addressRegion: input.region } : {}),
    },
  };
  if (point) {
    structuredData.geo = {
      "@type": "GeoCoordinates",
      latitude: Number(input.lat!.toFixed(5)),
      longitude: Number(input.lon!.toFixed(5)),
    };
  }

  return {
    title,
    description,
    path: `/places/${input.slug}`,
    image: input.image ?? null,
    structuredData,
  };
}

/** A via ferrata route page: name, place, point, plus a published grade. */
export function ferrataPageMeta(input: {
  slug: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  grade?: { raw: string; system: string } | null;
  lengthM?: number | null;
}): PageMeta {
  const locality = joinParts([input.region, input.country]);
  const point = coordinateLabel(input.lat, input.lon);
  const title = joinParts([`${input.name} — Via ferrata`, locality]) + (point ? ` (${point})` : "");
  const facts = [
    input.grade ? `Grade ${input.grade.raw}${input.grade.system ? ` (${input.grade.system})` : ""}.` : "",
    input.lengthM ? `Published length ${Math.round(input.lengthM)} m.` : "",
  ].filter(Boolean);
  return {
    title,
    description: shortText(
      `A protected climbing route in ${locality}.${facts.length ? ` ${facts.join(" ")}` : ""}`,
    ),
    path: `/ferrata/${input.slug}`,
    structuredData: placeStructuredData({
      name: input.name,
      url: absoluteUrl(`/ferrata/${input.slug}`),
      type: "Via ferrata",
      country: input.country,
      region: input.region,
      lat: input.lat,
      lon: input.lon,
    }),
  };
}

/** An alpine objective page: name, place, point and its published elevation. */
export function alpinePageMeta(input: {
  slug: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  elevation: number | null;
}): PageMeta {
  const locality = joinParts([input.region, input.country]);
  const point = coordinateLabel(input.lat, input.lon);
  const title = joinParts([`${input.name} — Alpine objective`, locality]) + (point ? ` (${point})` : "");
  const elevation =
    input.elevation !== null && Number.isFinite(input.elevation)
      ? `Elevation ${Math.round(input.elevation).toLocaleString("en-US")} m.`
      : "";
  return {
    title,
    description: shortText(
      `A mountain or wall with a documented ascent in ${locality}.${elevation ? ` ${elevation}` : ""}`,
    ),
    path: `/alpine/${input.slug}`,
    structuredData: placeStructuredData({
      name: input.name,
      url: absoluteUrl(`/alpine/${input.slug}`),
      type: "Alpine objective",
      country: input.country,
      region: input.region,
      lat: input.lat,
      lon: input.lon,
      extra: elevation ? { elevation: Math.round(input.elevation as number) } : {},
    }),
  };
}

/** A mountain-biking trail page: name, place and start point, from its record. */
export function trailPageMeta(input: {
  slug: string;
  name: string;
  region: string;
  country: string;
  summary: string;
  lat: number;
  lon: number;
}): PageMeta {
  const locality = joinParts([input.region, input.country]);
  const point = coordinateLabel(input.lat, input.lon);
  const title =
    joinParts([`${input.name} — Mountain biking`, locality]) +
    (point ? ` (${point})` : "");
  return {
    title,
    description: shortText(input.summary || `A mountain biking trail in ${locality}.`),
    path: `/cycling/${input.slug}`,
    structuredData: placeStructuredData({
      name: input.name,
      url: absoluteUrl(`/cycling/${input.slug}`),
      type: "Mountain biking trail",
      country: input.country,
      region: input.region,
      lat: input.lat,
      lon: input.lon,
    }),
  };
}

/** A surf break page: name, country and the point the source publishes. */
export function surfBreakPageMeta(input: {
  slug: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
}): PageMeta {
  const locality = joinParts([input.region, input.country]);
  const point = coordinateLabel(input.lat, input.lon);
  const title =
    joinParts([`${input.name} — Surf break`, locality]) +
    (point ? ` (${point})` : "");
  return {
    title,
    description: shortText(
      `A named surf break in ${locality}, with a takeoff point and an OpenStreetMap source.`,
    ),
    path: `/water/surfing/${input.slug}`,
    structuredData: placeStructuredData({
      name: input.name,
      url: absoluteUrl(`/water/surfing/${input.slug}`),
      type: "Surf break",
      country: input.country,
      region: input.region,
      lat: input.lat,
      lon: input.lon,
    }),
  };
}

/** A cave page: name, cave type and country, from the record's own words. */
export function cavePageMeta(input: {
  slug: string;
  name: string;
  country: string;
  region: string;
  caveType: string;
  description: string;
  lat: number | null;
  lon: number | null;
}): PageMeta {
  const locality = joinParts([input.region, input.country]);
  return {
    title: `${input.name} — ${input.caveType}, ${input.country}`,
    description: shortText(input.description || `A ${input.caveType.toLowerCase()} with a public visit in ${locality}.`),
    path: `/caving/${input.slug}`,
    structuredData: placeStructuredData({
      name: input.name,
      url: absoluteUrl(`/caving/${input.slug}`),
      type: input.caveType,
      country: input.country,
      region: input.region,
      lat: input.lat,
      lon: input.lon,
    }),
  };
}

/** One small Place block: the name, the type, the point and the country. */
function placeStructuredData(input: {
  name: string;
  url: string;
  type: string;
  country: string;
  region: string;
  lat: number | null;
  lon: number | null;
  extra?: Record<string, unknown>;
}): Record<string, unknown> {
  const point = coordinateLabel(input.lat, input.lon);
  return {
    "@context": "https://schema.org",
    "@type": "Place",
    name: input.name,
    url: input.url,
    additionalType: input.type,
    address: {
      "@type": "PostalAddress",
      addressCountry: input.country,
      ...(input.region ? { addressRegion: input.region } : {}),
    },
    ...(point
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: Number(input.lat!.toFixed(5)),
            longitude: Number(input.lon!.toFixed(5)),
          },
        }
      : {}),
    ...(input.extra ?? {}),
  };
}

export interface FixedRouteMetaInput {
  /** The published size of the list, when the list has one. */
  climbingCount?: number;
  /** The entries of a list page, in the order the page shows them. */
  items?: readonly { name: string; path: string }[];
}

/**
 * The fixed public pages. Each title names its own group, so no two index
 * pages and no detail page share a title.
 */
export function fixedPageMeta(path: string, input: FixedRouteMetaInput = {}): PageMeta {
  const climbing = (input.climbingCount ?? CLIMBING_CATALOGUE_COUNTS.mapPoints).toLocaleString("en-US");
  const items = input.items ?? [];
  const listData = (name: string, listPath: string): Record<string, unknown> | null =>
    items.length
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name,
          url: absoluteUrl(listPath),
          numberOfItems: items.length,
          itemListElement: items.slice(0, 20).map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            url: absoluteUrl(item.path),
          })),
        }
      : null;

  switch (path) {
    case "/":
      return {
        title: "Terrane — climbing places on one globe",
        description: shortText(
          `A globe of ${climbing} climbing places: crags, bouldering areas, via ferrata routes and alpine objectives, each with a source page.`,
        ),
        path: "/",
        structuredData: {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          url: SITE_ORIGIN,
        },
      };
    case "/explore":
      return {
        title: "Explore the globe — Terrane",
        description: shortText(
          "The climbing map: every published place as one point, with Discover search and nearby suggestions.",
        ),
        path: "/explore",
      };
    case "/places":
      return {
        title: "Climbing places — Terrane",
        description: shortText(
          `${climbing} climbing places by country and style, from OpenBeta, Mountain Project and OpenStreetMap records.`,
        ),
        path: "/places",
        structuredData: listData("Climbing places", "/places"),
      };
    case "/climbing":
      return {
        title: "Climbing catalogue — Terrane",
        description: shortText(
          "The climbing catalogue: crags, bouldering areas, via ferrata routes and alpine objectives, filtered by style and evidence.",
        ),
        path: "/climbing",
        structuredData: listData("Climbing catalogue", "/climbing"),
      };
    case "/cycling":
      return {
        title: "Mountain biking places — Terrane",
        description: shortText(
          "Mountain biking trails with a stored line, a source and a published status.",
        ),
        path: "/cycling",
        structuredData: listData("Mountain biking places", "/cycling"),
      };
    case "/caving":
      return {
        title: "Caving places — Terrane",
        description: shortText(
          "Show caves and guided caves with an official public visit.",
        ),
        path: "/caving",
        structuredData: listData("Caving places", "/caving"),
      };
    case "/water":
      return {
        title: "Surfing places — Terrane",
        description: shortText(
          `${SURF_BREAK_COUNT} named surf breaks in ${SURF_REGION}, each with a takeoff point and its own source."`,
        ),
        path: "/water",
        structuredData: listData("Surf breaks", "/water"),
      };
    case "/about/data":
      return {
        title: "Data and sources — Terrane",
        description: shortText(
          "Where the climbing, caving and alpine records come from, and what each record has to prove before it is published.",
        ),
        path: "/about/data",
      };
    case "/saved":
    case "/collections":
      return {
        title: "Saved lists — Terrane",
        description: "Lists of places saved in this browser.",
        path,
        private: true,
      };
    case "/signin":
      return {
        title: "Saved on this device — Terrane",
        description: "Save a place with the star on its page. Lists stay in this browser.",
        path,
        private: true,
      };
    case "/settings":
      return {
        title: "Settings — Terrane",
        description: "Account controls for this device.",
        path,
        private: true,
      };
    case "/moderation":
      return {
        title: "Review queue — Terrane",
        description: "The private review queue for community candidates.",
        path,
        private: true,
      };
    default:
      return {
        title: "Page not found — Terrane",
        description: "No page has this address.",
        path,
        private: true,
      };
  }
}

/** The paths `fixedPageMeta` answers with a real page. */
export const FIXED_PUBLIC_PATHS = [
  "/",
  "/explore",
  "/places",
  "/climbing",
  "/caving",
  "/cycling",
  "/water",
  "/about/data",
] as const;
export const FIXED_PRIVATE_PATHS = ["/saved", "/collections", "/signin", "/settings", "/moderation"] as const;
export const FIXED_META_PATHS = [...FIXED_PUBLIC_PATHS, ...FIXED_PRIVATE_PATHS] as const;

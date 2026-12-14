import catalog from "../../data/surfing/breaks.json";

/**
 * The surfing catalogue.
 *
 * One record is one surf break: a named spot where a wave breaks, with a
 * takeoff point. Every fact in a record names the source that states it. A
 * record from OpenStreetMap alone carries a name and a mapped point, nothing
 * more, and the page says so. A record is published only when the data gate
 * (`npm run validate:surfing`) passes it.
 */

export type BreakType =
  | "reef"
  | "point"
  | "beach"
  | "river-mouth"
  | "slab"
  | "artificial-reef";

export type SourceTier = "map-data" | "reference" | "authority" | "operator";

export interface SurfSource {
  id: string;
  name: string;
  url: string;
  tier: SourceTier;
  licence: string;
  licenceUrl: string;
  retrieved: string;
}

export interface SurfCoordinates {
  lat: number;
  lon: number;
  basis: string;
}

export interface SurfBreak {
  id: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  breakType: BreakType | null;
  coordinates: SurfCoordinates;
  bestSwell: string | null;
  bestWind: string | null;
  bestTide: string | null;
  bestSeason: string | null;
  difficulty: string | null;
  hazards: string[];
  accessNote: string | null;
  source: SurfSource;
  sources: SurfSource[];
  published: boolean;
}

export const BREAK_TYPE_LABELS: Record<BreakType, string> = {
  reef: "Reef break",
  point: "Point break",
  beach: "Beach break",
  "river-mouth": "River mouth",
  slab: "Slab",
  "artificial-reef": "Artificial reef",
};

export const BREAK_TYPES: readonly BreakType[] = [
  "reef",
  "point",
  "beach",
  "river-mouth",
  "slab",
  "artificial-reef",
];

const RECORDS = (catalog.breaks as unknown as SurfBreak[]).filter(
  (entry) => entry.published === true,
);

export const SURF_BREAKS: readonly SurfBreak[] = RECORDS;
export const SURF_BREAK_COUNT = SURF_BREAKS.length;

/** The region the pilot covers, as the data states it. */
export const SURF_REGION: string = catalog.region;

export function loadSurfBreaks(): SurfBreak[] {
  return SURF_BREAKS as SurfBreak[];
}

export function loadSurfBreak(slug: string): SurfBreak | undefined {
  return SURF_BREAKS.find((entry) => entry.slug === slug);
}

/** Countries with at least one published break, most breaks first. */
export function surfCountryCounts(
  breaks: readonly SurfBreak[],
): [string, number][] {
  const counts = new Map<string, number>();
  for (const entry of breaks) {
    counts.set(entry.country, (counts.get(entry.country) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
  );
}

/** Regions with at least one published break, most breaks first. */
export function surfRegionCounts(
  breaks: readonly SurfBreak[],
): [string, number][] {
  const counts = new Map<string, number>();
  for (const entry of breaks) {
    counts.set(entry.region, (counts.get(entry.region) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
  );
}

export function breakTypeLabel(entry: SurfBreak): string {
  return entry.breakType ? BREAK_TYPE_LABELS[entry.breakType] : "Not recorded";
}

export function surfBreakSearchText(entry: SurfBreak): string {
  return [entry.name, entry.country, entry.region, entry.breakType ?? ""]
    .join(" ")
    .toLowerCase();
}

/** The one-line source note a page shows when the record is map data only. */
export function surfSourceNote(entry: SurfBreak): string {
  return entry.source.tier === "map-data"
    ? "This record holds a name and a mapped point from OpenStreetMap. It states no break type, swell, tide or access fact."
    : entry.source.tier === "reference"
      ? "This record holds a name, a mapped point and the facts its reference source states."
      : "This record holds a name, a mapped point and the facts its source states.";
}

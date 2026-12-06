import type { RecordedActivityId } from "../types/activity";

/**
 * The four Adventure Projects sites are planning destinations, not data
 * sources. Their public data API closed in 2020 and their terms prohibit
 * crawlers and substantial downloads, so Terrane links a reader to their own
 * search for the named trail instead of copying their records.
 */
export interface TrailProject {
  id: "hiking" | "mtb" | "trail-run" | "powder";
  label: string;
  domain: string;
  activities: readonly string[];
  note: string;
}

export const TRAIL_PROJECTS: readonly TrailProject[] = [
  {
    id: "hiking",
    label: "Hiking Project",
    domain: "hikingproject.com",
    activities: [
      "hiking",
      "backpacking",
      "trekking",
      "peak-bagging",
      "scrambling",
      "mountaineering",
      "snowshoeing",
    ],
    note: "Search the trail on Hiking Project for its own guide and conditions",
  },
  {
    id: "mtb",
    label: "MTB Project",
    domain: "mtbproject.com",
    activities: ["mountain-biking"],
    note: "Search the ride on MTB Project for its own trail guide",
  },
  {
    id: "trail-run",
    label: "Trail Run Project",
    domain: "trailrunproject.com",
    activities: ["trail-running"],
    note: "Search the run on Trail Run Project for its own route guide",
  },
  {
    id: "powder",
    label: "Powder Project",
    domain: "powderproject.com",
    activities: [
      "skiing",
      "alpine-skiing",
      "backcountry-skiing",
      "ski-touring",
      "snowboarding",
      "splitboarding",
      "cross-country-skiing",
      "winter-mountaineering",
      "sledding",
    ],
    note: "Search the line on Powder Project for its own ski guide",
  },
] as const;

export interface TrailProjectLink {
  label: string;
  href: string;
  note: string;
}

/** One link per matching project, with the place name encoded as a search. */
export function trailProjectLinks(
  activities: readonly RecordedActivityId[],
  name: string,
): TrailProjectLink[] {
  const recorded = new Set<string>(activities);
  const query = encodeURIComponent(name.trim());
  return TRAIL_PROJECTS.filter((project) =>
    project.activities.some((activity) => recorded.has(activity)),
  ).map((project) => ({
    label: `Search ${project.label}`,
    href: `https://www.${project.domain}/search?q=${query}`,
    note: project.note,
  }));
}

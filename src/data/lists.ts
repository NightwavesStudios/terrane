import type { Peak } from "../types/geography";
import { ADK46_LIST, ADK46_PEAKS } from "./adk46";
import { CALIFORNIA_14ERS_LIST, CALIFORNIA_14ERS_PEAKS } from "./california14ers";
import { CATSKILL3500_LIST, CATSKILL3500_PEAKS } from "./catskills";
import { CO14ERS_LIST, CO14ERS_PEAKS } from "./co14ers";
import { CORBETTS_LIST, CORBETTS_PEAKS } from "./corbetts";
import { DONALDS_LIST, DONALDS_PEAKS } from "./donalds";
import { EIGHT_THOUSANDERS_LIST } from "./eightThousanders";
import { FURTHS_LIST, FURTHS_PEAKS } from "./furths";
import { GEORGIA_4000_LIST } from "./georgia4000";
import { GRAHAMS_LIST, GRAHAMS_PEAKS } from "./grahams";
import { MUNROS_LIST, MUNROS_PEAKS } from "./munros";
import { NE67_LIST } from "./newengland67";
import { NEHH_LIST } from "./newengland100";
import { NH48_LIST, NH48_PEAKS } from "./nh48";
import { NE115_LIST } from "./northeast115";
import {
  SEVEN_SUMMITS_BASS_LIST,
  SEVEN_SUMMITS_MESSNER_LIST,
} from "./sevenSummits";
import {
  SEVEN_SECOND_SUMMITS_BASS_LIST,
  SEVEN_SECOND_SUMMITS_MESSNER_LIST,
} from "./sevenSecondSummits";
import { STATE_HIGHPOINTS_LIST } from "./stateHighpoints";
import { UIAA_4000_LIST } from "./uiaa4000";
import { VOLCANIC_SEVEN_LIST, VOLCANIC_SEVEN_PEAKS } from "./volcanicSeven";
import { WAINWRIGHTS_LIST, WAINWRIGHTS_PEAKS } from "./wainwrights";

export interface MountainList {
  id: string;
  slug: string;
  title: string;
  publisher: string;
  publisherUrl: string;
  edition: string;
  version: string;
  sourceUrl: string;
  elevationSourceUrl?: string;
  license?: string;
  description: string;
  rules: string;
  shortName?: string;
  region?: string;
  searchTerms?: string[];
  peaks: Peak[];
}

export const LISTS: MountainList[] = [
  {
    ...NH48_LIST,
    peaks: NH48_PEAKS,
    elevationSourceUrl: NH48_LIST.sourceUrl,
    shortName: "NH 48",
    region: "New Hampshire, United States",
    searchTerms: ["new hampshire", "white mountains"],
  },
  {
    ...CO14ERS_LIST,
    peaks: CO14ERS_PEAKS,
    shortName: "CO 14ers",
    region: "Colorado, United States",
    searchTerms: ["colorado", "rockies"],
  },
  {
    ...MUNROS_LIST,
    peaks: MUNROS_PEAKS,
    license: "DoBIH data CC BY 4.0",
    shortName: "Munros",
    region: "Scotland, United Kingdom",
    searchTerms: ["scotland", "scottish highlands", "munros"],
  },
  {
    ...ADK46_LIST,
    peaks: ADK46_PEAKS,
    shortName: "ADK 46",
    region: "New York, United States",
    searchTerms: ["adirondack", "adirondacks", "new york"],
  },
  {
    ...CATSKILL3500_LIST,
    peaks: CATSKILL3500_PEAKS,
    shortName: "Catskills",
    region: "New York, United States",
    searchTerms: ["catskills", "catskill"],
  },
  { ...NE67_LIST },
  { ...NEHH_LIST },
  { ...NE115_LIST },
  { ...GEORGIA_4000_LIST },
  { ...SEVEN_SUMMITS_BASS_LIST },
  { ...SEVEN_SUMMITS_MESSNER_LIST },
  { ...CALIFORNIA_14ERS_LIST, peaks: CALIFORNIA_14ERS_PEAKS },
  { ...STATE_HIGHPOINTS_LIST },
  { ...UIAA_4000_LIST },
  { ...SEVEN_SECOND_SUMMITS_BASS_LIST },
  { ...SEVEN_SECOND_SUMMITS_MESSNER_LIST },
  { ...EIGHT_THOUSANDERS_LIST },
  { ...CORBETTS_LIST, peaks: CORBETTS_PEAKS },
  { ...DONALDS_LIST, peaks: DONALDS_PEAKS },
  { ...WAINWRIGHTS_LIST, peaks: WAINWRIGHTS_PEAKS },
  { ...FURTHS_LIST, peaks: FURTHS_PEAKS },
  { ...GRAHAMS_LIST, peaks: GRAHAMS_PEAKS },
  { ...VOLCANIC_SEVEN_LIST, peaks: VOLCANIC_SEVEN_PEAKS },
];

/**
 * Collapse list entries into one catalogue record per physical summit.
 *
 * The same summit can appear on several publisher lists. Its lists and ranks
 * are memberships, not duplicate peaks: search, logging, the globe and the peak
 * page must all use the same record.
 */
export function buildPeakCatalogue(lists: MountainList[]): Peak[] {
  const bySlug = new Map<string, Peak>();

  for (const list of lists) {
    for (const entry of list.peaks) {
      const existing = bySlug.get(entry.slug);
      if (!existing) {
        bySlug.set(entry.slug, {
          ...entry,
          listIds: [...new Set([...(entry.listIds ?? []), list.id])],
          listRanks:
            entry.rank === undefined ? undefined : { [list.id]: entry.rank },
        });
        continue;
      }

      existing.listIds = [
        ...new Set([
          ...(existing.listIds ?? []),
          ...(entry.listIds ?? []),
          list.id,
        ]),
      ];
      if (entry.rank !== undefined) {
        existing.listRanks = {
          ...(existing.listRanks ?? {}),
          [list.id]: entry.rank,
        };
      }

      // Keep the first complete fact for shared peaks; fill only what is missing.
      existing.elevationFt ??= entry.elevationFt;
      existing.prominenceM ??= entry.prominenceM;
      existing.prominenceFt ??= entry.prominenceFt;
      existing.location ??= entry.location;
      existing.range ??= entry.range;
      existing.description ??= entry.description;
      existing.lat ??= entry.lat;
      existing.lon ??= entry.lon;
      existing.isHighpoint ??= entry.isHighpoint;
      existing.sourceUrl ??= entry.sourceUrl;
      existing.elevationSourceUrl ??= entry.elevationSourceUrl;
      existing.osmUrl ??= entry.osmUrl;
    }
  }

  return [...bySlug.values()];
}

export const PEAKS: Peak[] = buildPeakCatalogue(LISTS);

export const PEAKS_BY_SLUG = new Map(PEAKS.map((peak) => [peak.slug, peak]));
export const LIST_BY_ID = new Map(LISTS.map((list) => [list.id, list]));
export const LIST_BY_SLUG = new Map(LISTS.map((list) => [list.slug, list]));

export function getPeak(slug: string): Peak | undefined {
  return PEAKS_BY_SLUG.get(slug);
}

export function getList(slug: string): MountainList | undefined {
  return LIST_BY_SLUG.get(slug) ?? LIST_BY_ID.get(slug);
}

export function getListForPeak(peak: Peak): MountainList[] {
  return (peak.listIds ?? [])
    .map((id) => LIST_BY_ID.get(id))
    .filter((list): list is MountainList => Boolean(list));
}

export function listShortName(list: MountainList): string {
  return list.shortName ?? list.title;
}

export function peakRankInList(
  peak: Peak,
  listId: string | undefined,
): number | undefined {
  return listId ? (peak.listRanks?.[listId] ?? peak.rank) : peak.rank;
}

export function peakListLabel(peak: Peak): string {
  return getListForPeak(peak)
    .map((list) => listShortName(list))
    .join(" · ");
}

import type { MountainListMetadata } from "../types/catalogue";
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

/**
 * Raw publisher-list seeds. This file is input data only: it does not build the
 * peak catalogue, resolve memberships or expose lookups. `src/data/catalogue.ts`
 * owns the catalogue and derives every runtime view from these seeds.
 */
export interface MountainList extends MountainListMetadata {
  peaks: Peak[];
}

export const LIST_SEEDS: MountainList[] = [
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

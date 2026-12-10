import type { Peak } from "../types/geography";
import { ADK46_PEAKS } from "./adk46";
import { CALIFORNIA_14ERS_PEAKS } from "./california14ers";
import { CATSKILL3500_PEAKS } from "./catskills";
import { CO14ERS_PEAKS } from "./co14ers";
import { CORBETTS_PEAKS } from "./corbetts";
import { DONALDS_PEAKS } from "./donalds";
import { EIGHT_THOUSANDERS_PEAKS } from "./eightThousanders";
import { FURTHS_PEAKS } from "./furths";
import { GEORGIA_4000_PEAKS } from "./georgia4000";
import { GRAHAMS_PEAKS } from "./grahams";
import { MUNROS_PEAKS } from "./munros";
import { NEHH_PEAKS } from "./newengland100";
import { NE67_PEAKS } from "./newengland67";
import { NH48_PEAKS } from "./nh48";
import { SEVEN_SECOND_SUMMITS_PEAKS } from "./sevenSecondSummits";
import { SEVEN_SUMMITS_PEAKS } from "./sevenSummits";
import { STATE_HIGHPOINTS_PEAKS } from "./stateHighpoints";
import { UIAA_4000_PEAKS } from "./uiaa4000";
import { VOLCANIC_SEVEN_PEAKS } from "./volcanicSeven";
import { WAINWRIGHTS_PEAKS } from "./wainwrights";

/**
 * Every summit that a publisher roster supplies.
 *
 * A roster states the summit as an ascent objective even when it records no
 * route character, so each record carries `rosterObjective`. Shared summits
 * (Everest, Snowdon, Mount Washington and others) appear once per roster here
 * and are merged into one catalogue record by slug.
 */
export const SUMMIT_ROSTER_PEAKS: Peak[] = [
  ...NH48_PEAKS,
  ...CO14ERS_PEAKS,
  ...MUNROS_PEAKS,
  ...ADK46_PEAKS,
  ...CATSKILL3500_PEAKS,
  ...NE67_PEAKS,
  ...NEHH_PEAKS,
  ...GEORGIA_4000_PEAKS,
  ...CALIFORNIA_14ERS_PEAKS,
  ...STATE_HIGHPOINTS_PEAKS,
  ...UIAA_4000_PEAKS,
  ...SEVEN_SUMMITS_PEAKS,
  ...SEVEN_SECOND_SUMMITS_PEAKS,
  ...EIGHT_THOUSANDERS_PEAKS,
  ...CORBETTS_PEAKS,
  ...DONALDS_PEAKS,
  ...WAINWRIGHTS_PEAKS,
  ...FURTHS_PEAKS,
  ...GRAHAMS_PEAKS,
  ...VOLCANIC_SEVEN_PEAKS,
].map((peak) => ({ ...peak, rosterObjective: true }));

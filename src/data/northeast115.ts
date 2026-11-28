import type { Peak } from "../types/geography";
import { ADK46_PEAKS } from "./adk46";
import { CATSKILL3500_BY_SLUG } from "./catskills";
import { NE67_PEAKS } from "./newengland67";

/**
 * The AMC Northeast 115.
 *
 * The award is still named the Northeast 111 Club, but its current list is
 * the 67 New England Four Thousand Footers plus the 46 Adirondack High Peaks
 * plus Slide and Hunter in the Catskills: 115 summits. Every member already
 * exists in one of those source lists, so this list adds no new catalogue
 * records and creates the shared memberships the catalogue is designed for.
 */
export const NORTHEAST_115_ID = "northeast115";

const SLIDE = CATSKILL3500_BY_SLUG.get("slide");
const HUNTER = CATSKILL3500_BY_SLUG.get("hunter");
if (!SLIDE || !HUNTER) throw new Error("Northeast 115 needs Slide and Hunter");

export const NE115_PEAKS: Peak[] = [
  ...NE67_PEAKS,
  ...ADK46_PEAKS,
  SLIDE,
  HUNTER,
]
  .sort(
    (a, b) =>
      (b.elevationFt ?? b.elevationM * 3.28084) -
      (a.elevationFt ?? a.elevationM * 3.28084),
  )
  .map((peak, index) => ({
    ...peak,
    rank: index + 1,
    listIds: [NORTHEAST_115_ID],
    listRanks: { [NORTHEAST_115_ID]: index + 1 },
  }));

if (NE115_PEAKS.length !== 115) {
  throw new Error(`Northeast 115 has ${NE115_PEAKS.length} entries`);
}

export const NE115_LIST = {
  id: NORTHEAST_115_ID,
  slug: "northeast-115",
  title: "Northeast 115",
  publisher: "Appalachian Mountain Club",
  publisherUrl: "https://www.amc4000footer.org/",
  edition: "Northeast 111 Club · current 115-peak list",
  version: "amc-ne115-2026",
  sourceUrl: "https://www.amc4000footer.org/the-lists-we-recognize.html",
  elevationSourceUrl:
    "https://www.amc4000footer.org/the-lists-we-recognize.html",
  license:
    "List membership: AMC. Facts inherit the New England 67, Adirondack 46 and Catskill 3500 sources.",
  description:
    "The AMC's current Northeast 115: 67 New England peaks, 46 Adirondack High Peaks, and Slide and Hunter in the Catskills.",
  rules:
    "Summit all 115 peaks. The AMC award is still called the Northeast 111 Club; the current roster is 67 New England + 46 Adirondack + Slide and Hunter. Every peak is shared with its source list.",
  shortName: "NE 115",
  region: "Northeastern United States",
  searchTerms: [
    "northeast",
    "northeast 115",
    "adirondacks",
    "catskills",
    "new england",
  ],
  peaks: NE115_PEAKS,
};

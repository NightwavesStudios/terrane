import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import {
  getList,
  getObjective,
  LISTS,
  PEAKS,
  PEAK_RECORDS,
} from "./data/catalogue";
import verification from "../public/data/verification.json";
import { CATALOGUE_COUNTS } from "./lib/catalogueCounts";
import { PEAK_AREAS } from "./lib/peakAreas";
import { peakDoabilitySource } from "./lib/verifiedPeaks";

const SUMMIT_NOTE = `${CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peaks: ${CATALOGUE_COUNTS.peakVerified.toLocaleString("en-US")} verified peak activities, ${CATALOGUE_COUNTS.peakSourceOnly.toLocaleString("en-US")} peak activities kept with their source record but without an access verdict, and ${CATALOGUE_COUNTS.peakIdentity.toLocaleString("en-US")} identity-only summit records.`;
const activitySeen = verification.counts.activity.byDiscipline as Record<
  string,
  { seen: number; verified: number }
>;
const seenIn = (...disciplines: string[]) =>
  disciplines.reduce(
    (total, discipline) => total + (activitySeen[discipline]?.verified ?? 0),
    0,
  );
function renderAt(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("App", () => {
  it("renders the shell and the merged catalogue", () => {
    const html = renderAt("/catalogue");

    expect(html).toContain("Explore");
    expect(html).toContain("Places");
    /* Experiences has no published content, so it is not in the main nav. */
    expect(html).not.toContain('href="/experiences"');
    expect(html).toContain('href="/saved"');
    expect(html).toContain("Saved");
    expect(html).not.toContain('href="/lists"');
    expect(html).not.toContain('href="/progress"');
    expect(html).toContain(SUMMIT_NOTE);
    expect(html).not.toContain('href="/crags"');
    expect(html).toContain('href="/places"');
    expect(html).toContain("K2");
  });

  it("keeps the Experiences route working without a nav entry", () => {
    const html = renderAt("/experiences");
    expect(html).toContain("The catalogue is the base.");
    expect(html).toContain("None are published yet.");
    expect(html).toContain('href="/places"');
  });

  it("renders Saved as an account state, never the 404 page", () => {
    const saved = renderAt("/saved");
    expect(saved).not.toContain("Off the map");
    expect(saved).not.toContain("404");
    expect(saved).toContain("Skip to content");

    const legacy = renderAt("/collections");
    expect(legacy).not.toContain("Off the map");
  });

  it("retires the lists index but keeps each list's own page", () => {
    const detail = renderAt("/lists/nh48");
    expect(detail).not.toContain('href="/lists"');
    expect(detail).toContain('href="/summits"');
    expect(detail).not.toContain('href="/progress"');
  });

  it("serves doability-verified peak pages and list memberships", () => {
    const list = LISTS.find((candidate) => candidate.id === "newengland67");
    expect(list).toBeDefined();
    expect(list!.peaks.length).toBeGreaterThan(0);
    expect(list!.peaks.length).toBeLessThan(67);

    const first = list!.peaks[0].slug;
    const objective = getObjective(first);
    expect(objective?.kind).toBe("summit");
    expect(objective?.peak).toBeDefined();

    const peakHtml = renderAt(`/peaks/${first}`);
    expect(peakHtml).toContain(objective!.name);
    expect(peakHtml).toContain(list!.title);

    const listHtml = renderAt(`/lists/${list!.slug}`);
    expect(listHtml).toContain(`${list!.peaks.length} published peak`);
    for (const peak of list!.peaks.slice(0, 3)) {
      expect(listHtml).toContain(`/peaks/${peak.slug}`);
    }
  });

  it("builds area pages from source range members", () => {
    const area = PEAK_AREAS.find((candidate) =>
      PEAKS.some((peak) => peak.range?.trim() === candidate.name),
    );
    expect(area).toBeDefined();

    const renderedAreaName = area!.name.replaceAll("&", "&amp;");
    const index = renderAt("/areas");
    expect(index).toContain(renderedAreaName);
    expect(index).toContain(`href="/areas/${area!.slug}"`);

    const member = PEAKS.find(
      (peak) => peak.range?.trim() === area!.name,
    );
    expect(member).toBeDefined();

    const page = renderAt(`/areas/${area!.slug}`);
    expect(page).toContain(member!.name.replaceAll("&", "&amp;"));
    expect(page).toContain("not a surveyed or administrative boundary");
    expect(page).toContain("Search Mountain Project");

    const peakPage = renderAt(`/peaks/${member!.slug}`);
    expect(peakPage).toContain(`href="/areas/${area!.slug}"`);
    expect(peakPage).toContain("Plan the climb.");

    const data = renderAt("/about/data");
    expect(data).toContain("mountain ranges");
    expect(data).toContain("global summit identity index is not a published peak layer");

    const missing = renderAt("/areas/not-an-area");
    expect(missing).toContain("No range");
  });

  it("publishes the combined climbing catalogue", () => {
    const home = renderAt("/");
    expect(home).toContain("/places");
    expect(home).not.toContain("/catalogue");
    expect(home).not.toContain("/crags");

    const catalogue = renderAt("/catalogue");
    expect(catalogue).toContain("<h1>Peaks");
    expect(catalogue).toContain(SUMMIT_NOTE);
    expect(catalogue).toContain("Peaks");
    expect(catalogue).toContain("Climbing places");
    expect(catalogue).toContain("K2");
    expect(catalogue).toContain("Liridon");
    expect(catalogue).toContain("CC BY-SA 4.0");
    expect(catalogue).not.toContain("Rumney");

    const legacyPeaks = renderAt("/peaks");
    expect(legacyPeaks).toContain(SUMMIT_NOTE);

    const retired = renderAt("/crags");
    expect(retired).toContain("404 / Off the map");
    expect(retired).not.toContain("Rumney");

    const data = renderAt("/about/data");
    expect(data).toContain("OpenBeta");
    expect(data).toContain("Mountain Project");
    expect(data).not.toContain("crag pilot");
    expect(data).toContain("Ice &amp; mixed");
  });

  it("retires the personal-record routes", () => {
    for (const path of ["/log", "/progress", "/import"]) {
      const html = renderAt(path);
      expect(html).not.toContain("No record yet");
      expect(html).not.toContain("Log a climb");
      expect(html).toContain("Skip to content");
    }
  });

  it("shows only doability-verified members in a publisher list", () => {
    const html = renderAt("/lists/nh48");

    expect(html).toContain("The");
    expect(html).toContain("New Hampshire 48.");
    /* All 48 source names are still in the publisher record, but none of them
       passed the current access gate, so no peak is shown as a place. */
    expect(html).toContain("0 published peaks");
    expect(html).not.toContain("/peaks/mount-tecumseh");
  });

  it("renders every published list with its source members", () => {
    for (const list of LISTS) {
      const html = renderAt(`/lists/${list.slug}`);
      const unit = list.subject === "route" ? "routes" : "peaks";

      expect(html, list.id).toContain(
        list.subject === "route" ? "Tensleep Canyon: Editor" : list.title,
      );
      if (list.subject === "route") {
        expect(html, list.id).toContain(`All ${list.objectives.length} ${unit}`);
        expect(html, list.id).toContain(list.objectives[0].name);
        expect(html, list.id).toContain(
          `/places/${list.objectives[0].placeSlug}`,
        );
      } else {
        const members = list.peaks;
        expect(html, list.id).toContain(`${members.length} published peak`);
        if (members.length) {
          expect(html, list.id).toContain(`/peaks/${members[0].slug}`);
        }
      }
    }
  });

  it("renders the combined places index and a climbing area lookup", () => {
    const index = renderAt("/places");
    expect(index).toContain("<h1>Climbing places");
    expect(index).toContain("Mountains &amp; Trails");
    expect(index).toContain("Source-backed outdoor catalogue");
    expect(index).toContain("Style");
    expect(index).toContain("All countries");
    expect(index).toContain(
      CATALOGUE_COUNTS.climbing.toLocaleString("en-US"),
    );
    expect(index).toContain("Yosemite Valley, California");
    expect(index).toContain("CC BY 2.0");
    expect(index).toContain(
      "commons.wikimedia.org/wiki/File:Climbing_in_Yosemite_Valley_-_01.jpg",
    );

    const caves = renderAt("/caves");
    expect(caves).toContain("Hang Son Doong, Vietnam");
    expect(caves).toContain("Dave Bunnell");
    expect(caves).toContain("CC BY-SA 4.0");

    const climbing = renderAt("/climbing");
    expect(climbing).toContain("<h1>Climbing places");
    expect(climbing).toContain('href="/climbing"');
    expect(climbing).toContain('href="/summits"');

    const summits = renderAt("/summits");
    expect(summits).toContain("<h1>Peaks");
    /* The rank column numbers the rows on screen: 1, 2, 3. */
    const ranks = [...summits.matchAll(/class="peak-row__rank" role="cell">(\d+)</g)].map(
      (match) => Number(match[1]),
    );
    expect(ranks.slice(0, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(summits).toContain(
      `Showing ${Math.min(120, PEAK_RECORDS.length).toLocaleString("en-US")} of ${PEAK_RECORDS.length.toLocaleString("en-US")} peaks`,
    );
    expect(summits).not.toContain("Doability verified");
    expect(summits).toContain('href="/climbing"');

    const lookup = renderAt("/places/griffin-falls-105923472");
    expect(lookup).toContain("Climbing areas / Loading");
    expect(lookup).toContain("griffin-falls-105923472");
  });

  it("renders the activity categories and their details", () => {
    const index = renderAt("/activities");
    expect(index).toContain("<h1>Water");
    expect(index).toContain("Kayaking");
    expect(index).toContain("Stand-up Paddleboarding");
    expect(index).toContain("checked 2026-12-06");
    expect(index).not.toContain("Activities <");
    expect(index).toContain(
      seenIn(
        "kayaking",
        "canoeing",
        "rafting",
        "tubing",
        "stand-up-paddleboarding",
        "canyoning",
        "surfing",
        "scuba-diving",
        "freediving",
        "snorkeling",
        "open-water-swimming",
      ).toLocaleString("en-US"),
    );

    const climbing = renderAt("/activities/climbing");
    expect(climbing).toContain("<h1>Climbing");
    expect(climbing).toContain("Via Ferrata");
    expect(climbing).toContain("Bouldering");
    expect(climbing).toContain("Single-Pitched Climbing");
    expect(climbing).toContain("Multi-Pitch Climbing");

    const caving = renderAt("/activities/caving");
    expect(caving).toContain("<h1>Caving");
    expect(caving).toContain("Show Caves");
    expect(caving).toContain("Loading the caving index");
    /* Caving is the cave catalogue: one Caves tab, not a second group that
       counts the same caves again. */
    expect(caving).toContain(`Caves <span>${CATALOGUE_COUNTS.cave}</span>`);
    expect(caving).not.toContain(`Caving <span>${CATALOGUE_COUNTS.cave}</span>`);
    expect(caving).toContain(
      `Show Caves <small>${verification.counts.cave.byDiscipline["show-caves"].verified}</small>`,
    );
    expect(caving).toContain(
      `Guided Caves <small>${verification.counts.cave.byDiscipline["guided-caving"].verified}</small>`,
    );
    expect(caving).toContain("other public-access caves stay");
    expect(caving).not.toContain("Source-only");

    const air = renderAt("/activities/air");
    expect(air).toContain("<h1>Air Sports");
    expect(air).toContain("Paragliding");
    expect(air).toContain("Hang gliding");
    expect(air).toContain("Loading the air sports index");
    expect(air).toContain(
      `Air Sports <span>${seenIn("paragliding", "hang-gliding").toLocaleString("en-US")}</span>`,
    );

    const snow = renderAt("/activities/snow-ice");
    expect(snow).toContain("<h1>Snow &amp; Ice");
    expect(snow).toContain("Downhill Skiing");
    expect(snow).toContain("Backcountry Skiing");
    expect(snow).toContain("Snowboarding");
    expect(snow).toContain("Cross-country Skiing");
    expect(snow).toContain("Snowshoeing");
    expect(snow).not.toContain("Ski touring");
    expect(snow).not.toContain("Winter mountaineering");
    expect(snow).not.toContain("Sledding");

    const detail = renderAt("/activities/gauley-river");
    expect(detail).toContain("Loading this place.");
    expect(detail).toContain("Fetching only the category this place belongs to.");
    expect(detail).not.toContain("Activities</dt>");

    const data = renderAt("/about/data");
    expect(data).toContain("Outdoor activity places");
    expect(data).toContain("Named public sources");
    expect(data).toContain("source-tagged (OpenStreetMap)");
    expect(data).not.toContain("source-verified");
  });

  it("renders the Tensleep route list and its place source hub", () => {
    const listHtml = renderAt("/lists/tensleep-editorial");
    expect(listHtml).toContain("Tensleep Canyon: Editor");
    expect(listHtml).toContain("All 12 routes");
    expect(listHtml).toContain("Testify");
    expect(listHtml).toContain("5.10c");
    expect(listHtml).toContain("/places/tensleep-canyon");
    expect(listHtml).toContain("USFS Bighorn climbing inventory");

    const placeHtml = renderAt("/places/tensleep-canyon");
    expect(placeHtml).toContain("Tensleep Canyon");
    expect(placeHtml).toContain("Verified place");
    expect(placeHtml).toContain("Tensleep Project Area boundary");
    expect(placeHtml).toContain("Tensleep Canyon: Editor");
  });

  it("renders the account surface and all list sources", () => {
    const signIn = renderAt("/signin");
    expect(signIn).toContain("Passkey account");
    expect(signIn).toContain("Create account");
    expect(signIn).toContain("Sign in");

    const data = renderAt("/about/data");
    expect(data).toContain("Data &amp;");
    expect(data).toContain("NH48.info catalog");
    expect(data).toContain("OpenStreetMap");
    expect(data).toContain("58 named summits");
  });

  it("shows verified members in publisher lists", () => {
    for (const slug of ["new-england-67", "georgia-4000", "co14ers"]) {
      const list = getList(slug)!;
      const members = list.peaks;
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`${members.length} published peak`);
      if (members.length) {
        expect(html, slug).toContain(`/peaks/${members[0].slug}`);
      }
    }
  });

  it("shows source members in the Scottish and English lists", () => {
    for (const slug of ["corbetts", "donalds", "wainwrights", "furths", "grahams"]) {
      const list = getList(slug)!;
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`${list.peaks.length} published peak`);
    }
  });

  it("shows source California, state-highpoint and UIAA members", () => {
    for (const slug of ["california-14ers", "state-highpoints", "uiaa-4000"]) {
      const list = getList(slug)!;
      const members = list.peaks;
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`${members.length} published peak`);
      if (members.length) {
        expect(html, slug).toContain(`/peaks/${members[0].slug}`);
      }
    }
  });

  it("shows both Seven Second Summits definitions", () => {
    for (const slug of ["seven-second-summits-bass", "seven-second-summits-messner"]) {
      const list = getList(slug)!;
      const html = renderAt(`/lists/${slug}`);
      expect(html).toContain(`${list.peaks.length} published peak`);
      for (const member of list.peaks.slice(0, 2)) {
        expect(html).toContain(`/peaks/${member.slug}`);
      }
    }
  });

  it("shows the eight-thousanders list", () => {
    const list = getList("eight-thousanders")!;
    const html = renderAt("/lists/eight-thousanders");
    expect(html).toContain(`${list.peaks.length} published peak`);
    for (const member of list.peaks.slice(0, 3)) {
      expect(html).toContain(`/peaks/${member.slug}`);
    }
  });

  it("shows the Seven Summits variants and the Volcanic Seven", () => {
    for (const slug of ["seven-summits-bass", "seven-summits-messner", "volcanic-seven"]) {
      const list = getList(slug)!;
      const html = renderAt(`/lists/${slug}`);
      expect(html).toContain(`${list.peaks.length} published peak`);
      if (list.peaks.length) {
        expect(html).toContain(`/peaks/${list.peaks[0].slug}`);
      }
    }
  });

  it("keeps the Colorado list's 58-name rule visible", () => {
    const html = renderAt("/lists/co14ers");
    expect(html).toContain("0 published peaks");
    expect(html).toContain("Colorado Mountain Club recognises 54");
    expect(html).not.toContain("/peaks/mount-elbert");
  });

  it("links a shared source peak from every list that contains it", () => {
    const shared = PEAKS.find((peak) => (peak.listIds?.length ?? 0) >= 2);
    expect(shared).toBeDefined();
    const lists = (shared!.listIds ?? [])
      .map((id) => LISTS.find((candidate) => candidate.id === id))
      .filter((list): list is NonNullable<typeof list> => Boolean(list));
    expect(lists.length).toBeGreaterThanOrEqual(2);

    for (const list of lists) {
      const html = renderAt(`/lists/${list.slug}`);
      expect(html, list.id).toContain(`/peaks/${shared!.slug}`);
    }

    const sharedPage = renderAt(`/peaks/${shared!.slug}`);
    for (const list of lists) {
      expect(sharedPage).toContain(list.title);
    }
  });

  it("publishes Everest and Half Dome with an evidence badge", () => {
    const everest = renderAt("/peaks/mount-everest");
    expect(everest).toContain("Mount Everest");
    expect(everest).toContain("Source only");

    const halfDome = renderAt("/peaks/half-dome");
    expect(halfDome).toContain("Half Dome");
    expect(halfDome).toContain("Identity record");
    expect(halfDome).toContain("No ascent route or activity is recorded");
  });

  it("renders an exact source page on every summit URL", () => {
    const sourced = PEAKS.find((peak) => peak.slug === "mount-mansfield")!;
    const source = peakDoabilitySource(sourced.slug)!;
    expect(source?.url).toBeTruthy();

    const page = renderAt(`/peaks/${sourced.slug}`);
    expect(page).toContain(source.url);
    expect(page).toContain("Plan the climb.");

    const unsourced = renderAt("/peaks/no-such-summit");
    expect(unsourced).toContain("no-such-summit");
    expect(unsourced).toContain("not one of the");
    expect(unsourced).not.toContain("Plan the climb.");
  });
});

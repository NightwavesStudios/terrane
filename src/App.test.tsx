import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { PEAKS, PEAK_RECORDS } from "./data/catalogue";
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

  it("does not render a list page for an old list URL", () => {
    /* The route redirects to /peaks in the browser. Static rendering cannot
       follow a Navigate effect, so this asserts the shell renders and no list
       page or 404 appears; the browser check follows the redirect. */
    for (const path of ["/lists", "/lists/nh48", "/lists/munros"]) {
      const html = renderAt(path);
      expect(html, path).toContain("Skip to content");
      expect(html, path).not.toContain("404 / Off the map");
      expect(html, path).not.toContain('href="/lists');
      expect(html, path).not.toContain("published peak");
    }
  });

  it("serves a doability-verified peak page", () => {
    const peak = PEAKS.find((candidate) => peakDoabilitySource(candidate.slug));
    expect(peak).toBeDefined();

    const peakHtml = renderAt(`/peaks/${peak!.slug}`);
    expect(peakHtml).toContain(peak!.name.replaceAll("&", "&amp;"));
    expect(peakHtml).toContain("Plan the climb.");
    expect(peakHtml).not.toContain('href="/lists');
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

  it("renders the Tensleep place and its route source hub", () => {
    const placeHtml = renderAt("/places/tensleep-canyon");
    expect(placeHtml).toContain("Tensleep Canyon");
    expect(placeHtml).toContain("Verified place");
    expect(placeHtml).toContain("Tensleep Project Area boundary");
    expect(placeHtml).toContain("USFS Bighorn climbing inventory");
  });

  it("renders the account surface and the data sources", () => {
    const signIn = renderAt("/signin");
    expect(signIn).toContain("Passkey account");
    expect(signIn).toContain("Create account");
    expect(signIn).toContain("Sign in");

    const data = renderAt("/about/data");
    expect(data).toContain("Data &amp;");
    expect(data).toContain("NH48.info catalog");
    expect(data).toContain("OpenStreetMap");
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

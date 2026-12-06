import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { ACTIVITY_GROUP_COUNTS } from "./data/activityPlaces";
import { getObjective, LISTS, PEAKS } from "./data/catalogue";
import { CAVES_META } from "./data/cavesMeta";
import { CLIMBING_SPOTS_META } from "./data/climbingSpotsMeta";
import { WORLD_SUMMITS_META } from "./data/worldSummits";
import { PEAK_AREAS } from "./lib/peakAreas";

const SUMMIT_NOTE = `${PEAKS.length.toLocaleString("en-US")} summits: 23 publisher lists and a global Wikidata index of ${WORLD_SUMMITS_META.count.toLocaleString("en-US")} mountains`;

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
    expect(html).toContain("Saved");
    expect(html).not.toContain('href="/lists"');
    expect(html).not.toContain('href="/progress"');
    expect(html).toContain(SUMMIT_NOTE);
    expect(html).not.toContain('href="/crags"');
    expect(html).toContain('href="/places"');
    expect(html).toContain("Mount Everest");
    expect(html).toContain("K2");
    expect(html).toContain("Global summit index");
  });

  it("retires the lists index but keeps each list's own page", () => {
    const detail = renderAt("/lists/nh48");
    expect(detail).not.toContain('href="/lists"');
    expect(detail).toContain('href="/summits"');
    expect(detail).not.toContain('href="/progress"');
  });

  it("serves peak pages and list memberships from the generalised catalogue", () => {
    const list = LISTS.find((candidate) => candidate.id === "nh48");
    expect(list).toBeDefined();

    const memberships = list!.objectiveSlugs;
    expect(memberships).toHaveLength(48);

    const first = memberships[0];
    const objective = getObjective(first);
    expect(objective?.kind).toBe("summit");
    expect(objective?.peak).toBeDefined();

    const peakHtml = renderAt(`/peaks/${first}`);
    expect(peakHtml).toContain(objective!.name);
    expect(peakHtml).toContain(list!.title);

    const listHtml = renderAt(`/lists/${list!.slug}`);
    expect(listHtml).toContain(`All ${memberships.length} peaks`);
    for (const slug of memberships.slice(0, 3)) {
      expect(listHtml).toContain(`/peaks/${slug}`);
    }
  });

  it("builds area pages from recorded range names", () => {
    const area = PEAK_AREAS.find((candidate) => candidate.name === "Cairngorms");
    expect(area).toBeDefined();

    const index = renderAt("/areas");
    expect(index).toContain("Cairngorms");
    expect(index).toContain(`href="/areas/${area!.slug}"`);

    const member = PEAKS.find((peak) => peak.range?.trim() === "Cairngorms");
    expect(member).toBeDefined();

    const page = renderAt(`/areas/${area!.slug}`);
    expect(page).toContain(member!.name);
    expect(page).toContain("not a surveyed or administrative boundary");
    expect(page).toContain("Search Mountain Project");

    const peakPage = renderAt(`/peaks/${member!.slug}`);
    expect(peakPage).toContain(`href="/areas/${area!.slug}"`);
    expect(peakPage).toContain("Plan the climb.");

    const data = renderAt("/about/data");
    expect(data).toContain("mountain ranges");
    expect(data).toContain("global Wikidata index of mountains");
    expect(data).toContain("mountains beyond");

    const missing = renderAt("/areas/not-an-area");
    expect(missing).toContain("No range");
  });

  it("publishes the combined climbing catalogue", () => {
    const home = renderAt("/");
    expect(home).toContain("/places");
    expect(home).not.toContain("/catalogue");
    expect(home).not.toContain("/crags");

    const catalogue = renderAt("/catalogue");
    expect(catalogue).toContain("<h1>Summits");
    expect(catalogue).toContain(SUMMIT_NOTE);
    expect(catalogue).toContain("Summits");
    expect(catalogue).toContain("Climbing areas");
    expect(catalogue).toContain("The Matterhorn, Valais Alps");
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

  it("renders the NH 48 list and its 48 rows", () => {
    const html = renderAt("/lists/nh48");

    expect(html).toContain("The");
    expect(html).toContain("New Hampshire 48.");
    expect(html).toContain("All 48 peaks");
    expect(html).toContain("Source-checked");
    expect(html).toContain("Mount Tecumseh");
  });

  it("renders every published list with its complete membership", () => {
    for (const list of LISTS) {
      const html = renderAt(`/lists/${list.slug}`);
      const unit = list.subject === "route" ? "routes" : "peaks";

      expect(html, list.id).toContain(
        list.subject === "route" ? "Tensleep Canyon: Editor" : list.title,
      );
      expect(html, list.id).toContain(`All ${list.objectives.length} ${unit}`);
      if (list.subject === "route") {
        expect(html, list.id).toContain(list.objectives[0].name);
        expect(html, list.id).toContain(
          `/places/${list.objectives[0].placeSlug}`,
        );
      } else {
        expect(html, list.id).toContain(`/peaks/${list.peaks[0].slug}`);
      }
    }
  });

  it("renders the combined places index and a climbing area lookup", () => {
    const index = renderAt("/places");
    expect(index).toContain("<h1>Climbing areas");
    expect(index).toContain("Mountains &amp; Trails");
    expect(index).toContain("Mountain Project");
    expect(index).toContain("Style");
    expect(index).toContain("All countries");
    expect(index).toContain(
      CLIMBING_SPOTS_META.count.toLocaleString("en-US"),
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
    expect(climbing).toContain("<h1>Climbing areas");
    expect(climbing).toContain('href="/climbing"');
    expect(climbing).toContain('href="/summits"');

    const summits = renderAt("/summits");
    expect(summits).toContain("<h1>Summits");
    expect(summits).toContain("Showing 120 of");
    expect(summits).toContain('href="/climbing"');

    const lookup = renderAt("/places/griffin-falls-105923472");
    expect(lookup).toContain("Climbing areas / Loading");
    expect(lookup).toContain("griffin-falls-105923472");
  });

  it("renders the activity categories and their details", () => {
    const index = renderAt("/activities");
    expect(index).toContain("<h1>Paddling");
    expect(index).toContain("Kayaking");
    expect(index).toContain("Stand-up paddleboarding");
    expect(index).toContain("checked 2026-12-06");
    expect(index).not.toContain("Activities <");
    expect(index).toContain(
      ACTIVITY_GROUP_COUNTS.paddling.toLocaleString("en-US"),
    );

    const climbing = renderAt("/activities/climbing");
    expect(climbing).toContain("<h1>Climbing");
    expect(climbing).toContain("Via ferrata");
    expect(climbing).toContain("Bouldering");

    const caving = renderAt("/activities/caving");
    expect(caving).toContain("<h1>Caving");
    expect(caving).toContain("Established show caves");
    expect(caving).toContain("Loading the caving index");
    expect(caving).toContain("Caving <span>502</span>");
    expect(caving).toContain(
      `Established show caves <small>${CAVES_META.verifiedDestinations}</small>`,
    );
    expect(caving).toContain(
      `Public-access caves <small>${CAVES_META.verifiedCaves}</small>`,
    );
    expect(caving).toContain(
      `Established guided caving <small>${CAVES_META.guidedCaves}</small>`,
    );

    const air = renderAt("/activities/air");
    expect(air).toContain("<h1>Air");
    expect(air).toContain("Paragliding");
    expect(air).toContain("Hang gliding");
    expect(air).toContain("Loading the air index");
    expect(air).toContain(
      `Air <span>${ACTIVITY_GROUP_COUNTS.air.toLocaleString("en-US")}</span>`,
    );

    const snow = renderAt("/activities/snow-ice");
    expect(snow).toContain("<h1>Snow &amp; Ice");
    expect(snow).toContain("Backcountry skiing");
    expect(snow).toContain("Snowboarding");
    expect(snow).toContain("Ski touring");
    expect(snow).toContain("Cross-country skiing");
    expect(snow).toContain("Snowshoeing");
    expect(snow).toContain("Winter mountaineering");
    expect(snow).toContain("Sledding");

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

  it("renders the New England 67 with shared New Hampshire records", () => {
    const html = renderAt("/lists/new-england-67");
    expect(html).toContain("All 67 peaks");
    expect(html).toContain("Katahdin, Baxter Peak");
    expect(html).toContain("Mount Washington");
  });

  it("renders the Georgia 4,000 list", () => {
    const html = renderAt("/lists/georgia-4000");
    expect(html).toContain("All 32 peaks");
    expect(html).toContain("Brasstown Bald");
  });

  it("renders the Corbetts, Donalds, Wainwrights, Furths and Grahams", () => {
    const corbetts = renderAt("/lists/corbetts");
    expect(corbetts).toContain("All 222 peaks");
    expect(corbetts).toContain("Merrick");

    const donalds = renderAt("/lists/donalds");
    expect(donalds).toContain("All 89 peaks");
    expect(donalds).toContain("Merrick");

    const wainwrights = renderAt("/lists/wainwrights");
    expect(wainwrights).toContain("All 214 peaks");
    expect(wainwrights).toContain("Scafell Pike");

    const furths = renderAt("/lists/furths");
    expect(furths).toContain("All 34 peaks");
    expect(furths).toContain("Snowdon");

    const grahams = renderAt("/lists/grahams");
    expect(grahams).toContain("All 231 peaks");
    expect(grahams).toContain("Beinn Talaidh");
  });

  it("renders the California, state-highpoint and UIAA lists", () => {
    const california = renderAt("/lists/california-14ers");
    expect(california).toContain("All 12 peaks");
    expect(california).toContain("Mount Whitney");

    const states = renderAt("/lists/state-highpoints");
    expect(states).toContain("All 50 peaks");
    expect(states).toContain("Mount Rainier");
    expect(states).toContain("Ebright Azimuth");

    const uiaa = renderAt("/lists/uiaa-4000");
    expect(uiaa).toContain("All 82 peaks");
    expect(uiaa).toContain("Mont Blanc");
  });

  it("renders both Seven Second Summits definitions", () => {
    const bass = renderAt("/lists/seven-second-summits-bass");
    expect(bass).toContain("All 7 peaks");
    expect(bass).toContain("Mount Townsend");

    const messner = renderAt("/lists/seven-second-summits-messner");
    expect(messner).toContain("All 7 peaks");
    expect(messner).toContain("Sumantri");
  });

  it("renders the fourteen eight-thousanders", () => {
    const html = renderAt("/lists/eight-thousanders");
    expect(html).toContain("All 14 peaks");
    expect(html).toContain("Kangchenjunga");
    expect(html).toContain("Shishapangma");
  });

  it("renders both Seven Summits definitions and the Volcanic Seven", () => {
    const bass = renderAt("/lists/seven-summits-bass");
    expect(bass).toContain("All 7 peaks");
    expect(bass).toContain("Mount Kosciuszko");
    expect(bass).toContain('href="/peaks/mount-everest"');

    const messner = renderAt("/lists/seven-summits-messner");
    expect(messner).toContain("All 7 peaks");
    expect(messner).toContain("Puncak Jaya");
    expect(messner).toContain('href="/peaks/mount-everest"');

    const volcanic = renderAt("/lists/volcanic-seven");
    expect(volcanic).toContain("All 7 peaks");
    expect(volcanic).toContain("Ojos del Salado");
    expect(volcanic).toContain("Mount Sidley");
  });

  it("renders the Colorado list without pretending it is the CMC 54", () => {
    const html = renderAt("/lists/co14ers");
    expect(html).toContain("All 58 peaks");
    expect(html).toContain("Colorado Mountain Club recognises 54");
    expect(html).toContain("Mount Elbert");
  });

  it("links a shared peak from every list that contains it", () => {
    const wainwrights = renderAt("/lists/wainwrights");
    expect(wainwrights).toContain('href="/peaks/scafell-pike"');

    const furths = renderAt("/lists/furths");
    expect(furths).toContain('href="/peaks/scafell-pike"');

    const newEngland = renderAt("/lists/new-england-67");
    const states = renderAt("/lists/state-highpoints");
    expect(newEngland).toContain('href="/peaks/mount-washington"');
    expect(states).toContain('href="/peaks/mount-washington"');

    const sharedPage = renderAt("/peaks/mount-washington");
    expect(sharedPage).toContain("New England 67");
    expect(sharedPage).toContain("50 U.S. State Highpoints");
  });

  it("labels peak sources and maps by the peak's list", () => {
    const adk = renderAt("/peaks/mount-marcy");
    expect(adk).toContain("Wikipedia peak article");
    expect(adk).toContain("Adirondack High Peaks");
    expect(adk).not.toContain("NH48.info catalog");

    const catskills = renderAt("/peaks/slide");
    expect(catskills).toContain("Catskill Hiker peak page");
    expect(catskills).toContain("Southern Catskills");

    const colorado = renderAt("/peaks/mount-elbert");
    expect(colorado).toContain("14ers.com peak page");

    const munros = renderAt("/peaks/ben-nevis-beinn-nibheis");
    expect(munros).toContain("DoBIH record");

    const sharedScottish = renderAt("/peaks/merrick");
    expect(sharedScottish).toContain("Corbetts");
    expect(sharedScottish).toContain("Donalds");
    expect(sharedScottish).toContain("DoBIH record");

    const wainwright = renderAt("/peaks/scafell-pike");
    expect(wainwright).toContain("Wainwrights");
    expect(wainwright).toContain("Furths");
    expect(wainwright).toContain("DoBIH record");

    const volcanic = renderAt("/peaks/pico-de-orizaba");
    expect(volcanic).toContain("Wikipedia Volcanic Seven Summits article");
  });
});

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { getObjective, LISTS, PEAKS } from "./data/catalogue";
import { CLIMBING_SPOTS_META } from "./data/climbingSpotsMeta";
import { PEAK_AREAS } from "./lib/peakAreas";

function renderAt(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("App", () => {
  it("renders the five-destination shell and the merged catalogue", () => {
    const html = renderAt("/catalogue");

    expect(html).toContain("Explore");
    expect(html).toContain("Places");
    expect(html).toContain("Lists");
    expect(html).toContain("Saved");
    expect(html).not.toContain('href="/progress"');
    expect(html).toContain("1,475 sourced summits from 23 complete publisher lists");
    expect(html).not.toContain('href="/crags"');
    expect(html).toContain('href="/places"');
    expect(html).toContain("Mount Elbert");
    expect(html).toContain("14,438 ft");
    expect(html).toContain("Mount Washington");
    expect(html).toContain("Ben Nevis");
    expect(html).toContain("Mount Marcy");
    expect(html).toContain("K2");
    expect(html).toContain("Mont Blanc");
  });

  it("groups lists into a tab per discipline", () => {
    const summits = renderAt("/lists");

    expect(summits).toContain("Alpine &amp; scrambling");
    expect(summits).toContain(">Bouldering</button>");
    expect(summits).toContain(">Caving</button>");
    expect(summits).toContain("Publisher lists");
    expect(summits).toContain('href="/lists/nh48"');
    expect(summits).not.toContain("More than peak bagging.");
    expect(summits).not.toContain("Sport crags to start with");

    const rock = renderAt("/lists?tab=rock");
    expect(rock).toContain("Sport crags to start with");
    expect(rock).toContain("Trad and big-wall crags");
    expect(rock).toContain('href="/places/kalymnos-obefcc68afad61"');
    expect(rock).toContain('href="/lists/tensleep-editorial"');
    expect(rock).not.toContain('href="/lists/nh48"');

    const caving = renderAt("/lists?tab=caving");
    expect(caving).toContain("Show caves to start with");
    expect(caving).toContain('href="/caves/postojna-cave-n6618776334"');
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
    expect(data).toContain("catalogue areas");
    expect(data).toContain("no independent global peak layer");

    const missing = renderAt("/areas/not-an-area");
    expect(missing).toContain("No area");
  });

  it("publishes the combined climbing catalogue", () => {
    const home = renderAt("/");
    expect(home).toContain("/places");
    expect(home).not.toContain("/catalogue");
    expect(home).not.toContain("/crags");

    const catalogue = renderAt("/catalogue");
    expect(catalogue).toContain("Every sourced");
    expect(catalogue).toContain("1,475 sourced summits");
    expect(catalogue).toContain("Summits");
    expect(catalogue).toContain("Climbing spots");
    expect(catalogue).not.toContain("Rumney");

    const legacyPeaks = renderAt("/peaks");
    expect(legacyPeaks).toContain(
      "1,475 sourced summits from 23 complete publisher lists",
    );

    const retired = renderAt("/crags");
    expect(retired).toContain("404 / Off the map");
    expect(retired).not.toContain("Rumney");

    const data = renderAt("/about/data");
    expect(data).toContain("OpenBeta");
    expect(data).toContain("Mountain Project");
    expect(data).not.toContain("crag pilot");
    expect(data).toContain("Ice &amp; mixed");
  });

  it("renders the Progress empty state without invented statistics", () => {
    const html = renderAt("/progress");

    expect(html).toContain("Your first");
    expect(html).toContain("ascent");
    expect(html).toContain("No record yet");
    expect(html).toContain("Start with one summit.");
    expect(html).not.toContain("1,234");
  });

  it("renders the NH 48 list and its 48 rows", () => {
    const html = renderAt("/lists/nh48");

    expect(html).toContain("The");
    expect(html).toContain("New Hampshire 48.");
    expect(html).toContain("All 48 peaks");
    expect(html).toContain("Not started");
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

  it("renders the combined places index and a climbing spot lookup", () => {
    const index = renderAt("/places");
    expect(index).toContain("Every climbing");
    expect(index).toContain("Mountain Project");
    expect(index).toContain(
      CLIMBING_SPOTS_META.count.toLocaleString("en-US"),
    );

    const lookup = renderAt("/places/griffin-falls-105923472");
    expect(lookup).toContain("Places / Loading");
    expect(lookup).toContain("griffin-falls-105923472");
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

  it("renders the local-record surface and all list sources", () => {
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

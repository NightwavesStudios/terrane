import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { getList, getObjective, LISTS } from "./data/catalogue";
import { WORLD_SUMMITS_META } from "./data/worldSummits";
import verification from "../public/data/verification.json";
import { VERIFIED_PEAK_AREAS } from "./lib/peakAreas";
import { peakDoabilitySource, VERIFIED_PEAKS } from "./lib/verifiedPeaks";

const SUMMIT_NOTE = `${VERIFIED_PEAKS.length.toLocaleString("en-US")} doability-verified summits: 23 publisher lists and a global Wikidata index of ${WORLD_SUMMITS_META.count.toLocaleString("en-US")} mountains`;
const activityVerified = verification.counts.activity.byDiscipline as Record<
  string,
  { verified: number }
>;
const verifiedIn = (...disciplines: string[]) =>
  disciplines.reduce(
    (total, discipline) => total + (activityVerified[discipline]?.verified ?? 0),
    0,
  );
const verifiedMembers = (listId: string) =>
  VERIFIED_PEAKS.filter((peak) => peak.listIds?.includes(listId));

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
    expect(html).toContain("K2");
    expect(html).toContain("global Wikidata index");
  });

  it("retires the lists index but keeps each list's own page", () => {
    const detail = renderAt("/lists/nh48");
    expect(detail).not.toContain('href="/lists"');
    expect(detail).toContain('href="/summits"');
    expect(detail).not.toContain('href="/progress"');
  });

  it("serves verified peak pages and only verified list memberships", () => {
    const list = LISTS.find((candidate) => candidate.id === "newengland67");
    expect(list).toBeDefined();
    expect(list!.objectiveSlugs).toHaveLength(67);

    const first = verifiedMembers("newengland67")[0].slug;
    const objective = getObjective(first);
    expect(objective?.kind).toBe("summit");
    expect(objective?.peak).toBeDefined();

    const peakHtml = renderAt(`/peaks/${first}`);
    expect(peakHtml).toContain(objective!.name);
    expect(peakHtml).toContain(list!.title);

    const listHtml = renderAt(`/lists/${list!.slug}`);
    expect(listHtml).toContain(`All ${verifiedMembers("newengland67").length} peaks`);
    for (const peak of verifiedMembers("newengland67").slice(0, 3)) {
      expect(listHtml).toContain(`/peaks/${peak.slug}`);
    }
  });

  it("builds area pages only from verified range members", () => {
    const area = VERIFIED_PEAK_AREAS.find((candidate) =>
      VERIFIED_PEAKS.some((peak) => peak.range?.trim() === candidate.name),
    );
    expect(area).toBeDefined();

    const index = renderAt("/areas");
    expect(index).toContain(area!.name);
    expect(index).toContain(`href="/areas/${area!.slug}"`);

    const member = VERIFIED_PEAKS.find(
      (peak) => peak.range?.trim() === area!.name,
    );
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
    expect(data).toContain("global index includes");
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

  it("gates an unverified publisher list without hiding its record", () => {
    const html = renderAt("/lists/nh48");

    expect(html).toContain("The");
    expect(html).toContain("New Hampshire 48.");
    expect(html).toContain("All 0 peaks");
    expect(html).toContain("No member of this publisher list has a live exact");
    expect(html).not.toContain("/peaks/mount-tecumseh");
  });

  it("renders every published list with only verified members", () => {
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
        const members = verifiedMembers(list.id);
        expect(html, list.id).toContain(`All ${members.length} peaks`);
        if (members.length) {
          expect(html, list.id).toContain(`/peaks/${members[0].slug}`);
        } else {
          expect(html, list.id).toContain(
            "No member of this publisher list has a live exact",
          );
        }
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
      verification.counts.climbing.verified.toLocaleString("en-US"),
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
    expect(summits).toContain(
      `Showing ${VERIFIED_PEAKS.length} of ${VERIFIED_PEAKS.length} summits`,
    );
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
      verifiedIn(
        "kayaking",
        "canoeing",
        "rafting",
        "tubing",
        "stand-up-paddleboarding",
      ).toLocaleString("en-US"),
    );

    const climbing = renderAt("/activities/climbing");
    expect(climbing).toContain("<h1>Climbing");
    expect(climbing).toContain("Via ferrata");
    expect(climbing).toContain("Bouldering");

    const caving = renderAt("/activities/caving");
    expect(caving).toContain("<h1>Caving");
    expect(caving).toContain("Established show caves");
    expect(caving).toContain("Loading the caving index");
    expect(caving).toContain(`Caving <span>${verification.counts.cave.verified}</span>`);
    expect(caving).toContain(
      `Established show caves <small>${verification.counts.cave.byDiscipline["show-caves"].verified}</small>`,
    );
    expect(caving).toContain(
      `Public-access caves <small>${verification.counts.cave.byDiscipline["public-access-caves"].verified}</small>`,
    );
    expect(caving).toContain(
      `Established guided caving <small>${verification.counts.cave.byDiscipline["guided-caving"].verified}</small>`,
    );

    const air = renderAt("/activities/air");
    expect(air).toContain("<h1>Air");
    expect(air).toContain("Paragliding");
    expect(air).toContain("Hang gliding");
    expect(air).toContain("Loading the air index");
    expect(air).toContain(
      `Air <span>${verifiedIn("paragliding", "hang-gliding").toLocaleString("en-US")}</span>`,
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

  it("shows only verified members in publisher lists", () => {
    for (const slug of ["new-england-67", "georgia-4000", "co14ers"]) {
      const list = getList(slug)!;
      const members = verifiedMembers(list.id);
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`All ${members.length} peaks`);
      if (members.length === 0) {
        expect(html, slug).toContain(
          "No member of this publisher list has a live exact",
        );
      } else {
        expect(html, slug).toContain(`/peaks/${members[0].slug}`);
      }
    }
  });

  it("shows only verified members in the Scottish and English lists", () => {
    for (const slug of ["corbetts", "donalds", "wainwrights", "furths", "grahams"]) {
      const list = getList(slug)!;
      const members = verifiedMembers(list.id);
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`All ${members.length} peaks`);
    }
  });

  it("shows only verified California, state-highpoint and UIAA members", () => {
    for (const slug of ["california-14ers", "state-highpoints", "uiaa-4000"]) {
      const list = getList(slug)!;
      const members = verifiedMembers(list.id);
      const html = renderAt(`/lists/${slug}`);
      expect(html, slug).toContain(`All ${members.length} peaks`);
      if (members.length) {
        expect(html, slug).toContain(`/peaks/${members[0].slug}`);
      }
    }
  });

  it("gates both Seven Second Summits definitions to verified members", () => {
    for (const slug of ["seven-second-summits-bass", "seven-second-summits-messner"]) {
      const list = getList(slug)!;
      const members = verifiedMembers(list.id);
      const html = renderAt(`/lists/${slug}`);
      expect(html).toContain(`All ${members.length} peaks`);
      for (const member of members.slice(0, 2)) {
        expect(html).toContain(`/peaks/${member.slug}`);
      }
    }
  });

  it("gates the eight-thousanders to verified members", () => {
    const list = getList("eight-thousanders")!;
    const members = verifiedMembers(list.id);
    const html = renderAt("/lists/eight-thousanders");
    expect(html).toContain(`All ${members.length} peaks`);
    for (const member of members.slice(0, 3)) {
      expect(html).toContain(`/peaks/${member.slug}`);
    }
  });

  it("gates the Seven Summits variants and the Volcanic Seven", () => {
    for (const slug of ["seven-summits-bass", "seven-summits-messner", "volcanic-seven"]) {
      const list = getList(slug)!;
      const members = verifiedMembers(list.id);
      const html = renderAt(`/lists/${slug}`);
      expect(html).toContain(`All ${members.length} peaks`);
      if (members.length) {
        expect(html).toContain(`/peaks/${members[0].slug}`);
      } else {
        expect(html).toContain("No member of this publisher list has a live exact");
      }
    }
  });

  it("does not pretend the unverified Colorado list is the CMC 54", () => {
    const html = renderAt("/lists/co14ers");
    expect(html).toContain("All 0 peaks");
    expect(html).toContain("Colorado Mountain Club recognises 54");
    expect(html).not.toContain("/peaks/mount-elbert");
  });

  it("links a shared verified peak from every list that contains it", () => {
    const shared = VERIFIED_PEAKS.find((peak) => (peak.listIds?.length ?? 0) >= 2);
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

  it("renders the exact doability source and rejects unverified summit URLs", () => {
    const verified = VERIFIED_PEAKS.find((peak) => peak.slug === "mount-mansfield")!;
    const source = peakDoabilitySource(verified.slug)!;
    expect(source?.url).toBeTruthy();

    const page = renderAt(`/peaks/${verified.slug}`);
    expect(page).toContain("live doability source");
    expect(page).toContain(source.url);
    expect(page).toContain("Plan the climb.");

    const unverified = renderAt("/peaks/mount-marcy");
    expect(unverified).toContain("No summit");
    expect(unverified).not.toContain("Plan the climb.");
  });
});

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { CATALOGUE_COUNTS } from "./lib/catalogueCounts";

function renderAt(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("App", () => {
  it("renders the shell and the climbing catalogue", () => {
    const html = renderAt("/places");

    expect(html).toContain("Explore");
    expect(html).toContain("Places");
    /* Experiences has no published content, so it is not in the main nav. */
    expect(html).not.toContain('href="/experiences"');
    expect(html).toContain('href="/saved"');
    expect(html).toContain("Saved");
    expect(html).not.toContain('href="/lists"');
    expect(html).not.toContain('href="/progress"');
    expect(html).not.toContain('href="/crags"');
    expect(html).not.toContain('href="/summits"');
    expect(html).not.toContain('href="/peaks"');
    expect(html).toContain('href="/places"');
    expect(html).toContain("Climbing places");
    expect(html).toContain(
      CATALOGUE_COUNTS.climbing.toLocaleString("en-US"),
    );
    expect(html).not.toContain("<h1>Peaks");
  });

  it("sends retired section URLs to the climbing catalogue", () => {
    for (const path of [
      "/caves",
      "/caves/son-doong",
      "/activities",
      "/activities/water",
      "/trails/appalachian-trail",
      "/experiences",
      "/catalogue",
      "/peaks",
      "/peaks/mount-everest",
      "/summits",
      "/areas",
      "/areas/sawatch",
      "/lists",
      "/lists/nh48",
      "/lists/munros",
    ]) {
      const html = renderAt(path);
      expect(html, path).not.toContain("Off the map");
      expect(html, path).toContain("Skip to content");
      expect(html, path).not.toContain('href="/peaks');
      expect(html, path).not.toContain('href="/summits');
    }
  });

  it("renders Saved for a reader with no account, never the 404 page", () => {
    const saved = renderAt("/saved");
    expect(saved).not.toContain("Off the map");
    expect(saved).not.toContain("404");
    expect(saved).toContain("Skip to content");

    const legacy = renderAt("/collections");
    expect(legacy).not.toContain("Off the map");
  });

  it("publishes the climbing catalogue and the climbing filters", () => {
    const home = renderAt("/");
    expect(home).toContain("climbing places");
    expect(home).not.toContain("Peaks");
    expect(home).not.toContain("Summits");
    expect(home).not.toContain("/catalogue");
    expect(home).not.toContain("/crags");

    const index = renderAt("/places");
    expect(index).toContain("<h1>Climbing places");
    expect(index).toContain("Source-backed climbing catalogue");
    expect(index).not.toContain("Mountains &amp; Trails");
    expect(index).not.toContain("Caves");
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

    const climbing = renderAt("/climbing");
    expect(climbing).toContain("<h1>Climbing places");
    expect(climbing).toContain('href="/explore?category=climbing"');
    expect(climbing).not.toContain('href="/summits"');
    expect(climbing).not.toContain("Peaks");

    const lookup = renderAt("/places/griffin-falls-105923472");
    expect(lookup).toContain("Climbing places / Loading");
    expect(lookup).toContain("griffin-falls-105923472");
  });

  it("renders the Tensleep place and its route source hub", () => {
    const placeHtml = renderAt("/places/tensleep-canyon");
    expect(placeHtml).toContain("Tensleep Canyon");
    expect(placeHtml).toContain("Verified place");
    expect(placeHtml).toContain("Tensleep Project Area boundary");
    expect(placeHtml).toContain("USFS Bighorn climbing inventory");
  });

  it("renders the saved surface and the data sources", () => {
    /* The old account URL opens the saved lists: saving needs no account. */
    const signIn = renderAt("/signin");
    expect(signIn).toContain("Saved on this");
    expect(signIn).toContain("Open saved lists");
    expect(signIn).not.toContain("Passkey");
    expect(signIn).not.toContain("Create account");

    const data = renderAt("/about/data");
    expect(data).toContain("Data &amp;");
    expect(data).toContain("Climbing places");
    expect(data).toContain("OpenBeta");
    expect(data).toContain("OpenStreetMap");
    expect(data).toContain("Ice &amp; mixed");
    expect(data).not.toContain("crag pilot");
    expect(data).not.toContain("peak activities");
    expect(data).not.toContain("summit");
  });

  it("retires the personal-record routes", () => {
    for (const path of ["/log", "/progress", "/import"]) {
      const html = renderAt(path);
      expect(html).not.toContain("No record yet");
      expect(html).not.toContain("Log a climb");
      expect(html).toContain("Skip to content");
    }
  });

  it("keeps a genuinely unknown URL on the 404 page", () => {
    const retired = renderAt("/crags");
    expect(retired).toContain("404 / Off the map");
    expect(retired).not.toContain("Rumney");
  });
});

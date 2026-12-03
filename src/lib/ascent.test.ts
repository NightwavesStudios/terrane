import { describe, expect, it } from "vitest";
import {
  ASCENT_STYLES,
  ascentStyleLabel,
  classifyAscentRoute,
  cleanRouteText,
} from "./ascent";

describe("sourced ascent classification", () => {
  it("reads the standard-route descriptions Wikipedia actually records", () => {
    const cases: [string, string][] = [
      ["Pony track and mountain path", "hike"],
      ["[[Mount Whitney Trail]] ({{YDS|1}})", "hike"],
      ["Northeast Ridge: Hike, {{YDS|1}}", "hike"],
      ["Hike via south slope of volcano", "hike"],
      ["3.5 mile (5.6 km) hike on [[Grays Peak Trail]]", "hike"],
      ["Keyhole: Scramble, {{YDS|3}}", "scramble"],
      ["South Slopes: Easy Scramble, {{YDS|3}}", "scramble"],
      ["Class 4 rock step", "scramble"],
      ["West Buttress Route (glacier/snow climb)", "mountaineering"],
      ["Hörnli ridge (AD, rock/mixed climb)", "mountaineering"],
      ["PD, glacier 35°, [[Grade (climbing)#UIAA|UIAA II]]", "mountaineering"],
      ["rock/ice climb via Disappointment Cleaver", "mountaineering"],
      ["Avalanche Gulch talus/snow climb", "mountaineering"],
      ["snow (ice) climb", "mountaineering"],
      ["Mountaineering", "mountaineering"],
      ["Major Expedition", "mountaineering"],
      ["Climbing", "mountaineering"],
      ["YDS Grade VI", "mountaineering"],
      ["trekking via Peppara Wildlife Sanctuary", "hike"],
    ];
    for (const [route, style] of cases) {
      expect(classifyAscentRoute(route), route).toMatchObject({ style });
    }
  });

  it("keeps blank, broken and unrecognised values unknown", () => {
    expect(classifyAscentRoute("")).toBeNull();
    expect(classifyAscentRoute("   ")).toBeNull();
    expect(classifyAscentRoute("}}")).toBeNull();
    expect(classifyAscentRoute("| mapframe = yes")).toBeNull();
    expect(classifyAscentRoute("South-west face, unnamed line")).toBeNull();
    expect(classifyAscentRoute("South ridge")).toBeNull();
    expect(classifyAscentRoute("Aerial tramway")).toBeNull();
    expect(classifyAscentRoute("Paved road")).toBeNull();
  });

  it("cleans markup without adding words", () => {
    expect(cleanRouteText("[[Hiking]]")).toBe("Hiking");
    expect(cleanRouteText("{{YDS|3}}")).toBe("YDS 3");
    expect(cleanRouteText("Glacier climb<ref name=\"nps\" />")).toBe(
      "Glacier climb",
    );
    expect(cleanRouteText("Snow climb<ref>{{cite web|url=x}}</ref>")).toBe(
      "Snow climb",
    );
    expect(cleanRouteText("  Ridge   walk  ")).toBe("Ridge walk");
  });

  it("caps a long description at a word boundary", () => {
    const label = cleanRouteText(`${"long route description ".repeat(20)}end`);
    expect(label.length).toBeLessThanOrEqual(141);
    expect(label.endsWith("…")).toBe(true);
  });

  it("labels the three styles", () => {
    expect(ASCENT_STYLES.map((style) => style.id)).toEqual([
      "hike",
      "scramble",
      "mountaineering",
    ]);
    expect(ascentStyleLabel("scramble")).toBe("Scramble");
    expect(ascentStyleLabel(undefined)).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import {
  classifyDoabilitySource,
  DISCIPLINE_SOURCE_POLICY,
} from "./doability-registry.mjs";

describe("doability source registry", () => {
  it("accepts exact government, project and operator pages", () => {
    expect(
      classifyDoabilitySource("https://www.nps.gov/yose/planyourvisit/hiking.htm", {
        group: "mountains-trails",
      }).class,
    ).toBe("land_manager");
    expect(
      classifyDoabilitySource("https://www.mountainproject.com/area/105714336", {
        group: "climbing",
      }).class,
    ).toBe("project_exact");
    expect(
      classifyDoabilitySource(
        "https://openskimap.org/?obj=1921571a94bf67a1428bfcdcf7faec1cf168858d",
        { group: "snow-ice" },
      ).accepted,
    ).toBe(false);
    expect(
      classifyDoabilitySource(
        "https://www.leisurelands.nl/ontdek-recreatiegebieden-leisurelands/hilgelo",
        { kind: "website", group: "water" },
      ).accepted,
    ).toBe(true);
  });

  it("rejects identity pages, search URLs and social aggregators", () => {
    expect(
      classifyDoabilitySource("https://en.wikipedia.org/wiki/Mount_Rainier", {
        group: "mountains-trails",
      }).reason,
    ).toBe("identity_source_is_not_doability_proof");
    expect(
      classifyDoabilitySource(
        "https://www.mountainproject.com/search?q=Wrinkled%20Rock",
        { group: "climbing" },
      ).reason,
    ).toBe("search_url");
    expect(
      classifyDoabilitySource("https://www.tripadvisor.com/Attraction_Review", {
        kind: "website",
      }).accepted,
    ).toBe(false);
    expect(
      classifyDoabilitySource("https://www.recreation.gov/search?q=Mount%20Rainier", {
        group: "mountains-trails",
      }).reason,
    ).toBe("search_url");
    expect(
      classifyDoabilitySource("https://www.nps.gov/", {
        group: "mountains-trails",
      }).reason,
    ).toBe("generic_homepage");
  });

  it("documents a policy for every activity family", () => {
    expect(Object.keys(DISCIPLINE_SOURCE_POLICY).sort()).toEqual([
      "air",
      "caving",
      "climbing",
      "cycling",
      "mountains",
      "paddling",
      "snow",
      "water",
    ]);
    for (const policy of Object.values(DISCIPLINE_SOURCE_POLICY)) {
      expect(policy.accepted.length).toBeGreaterThan(0);
      expect(policy.preferred.length).toBeGreaterThan(0);
    }
  });
});

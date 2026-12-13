import { describe, expect, it } from "vitest";
import {
  CAVES,
  CAVE_COUNT,
  CAVE_TAB_LABELS,
  caveAccessSummary,
  caveCountryCounts,
  caveSeason,
  cavesForActivity,
  loadCave,
  loadCaves,
} from "./caving";
import meta from "../../data/caving/meta.json";
import catalog from "../../data/caving/caves.json";

/**
 * The caving catalogue the app serves. The data gate proves the records are
 * honest; these tests prove the app reads the same records, publishes only
 * what the gate allows, and keeps one cave to one page.
 */
describe("caving catalogue", () => {
  it("publishes only the verified records", () => {
    const verified = (catalog.caves as { verification: string }[]).filter(
      (cave) => cave.verification === "VERIFIED",
    );
    expect(CAVE_COUNT).toBe(verified.length);
    expect(CAVE_COUNT).toBe(meta.published);
  });

  it("gives each cave one record with one stable page", () => {
    const slugs = new Set(CAVES.map((cave) => cave.slug));
    expect(slugs.size).toBe(CAVES.length);
    for (const cave of CAVES) {
      expect(loadCave(cave.slug)?.id).toBe(cave.id);
    }
  });

  it("lists a cave under both tabs when it offers both activities", () => {
    const both = CAVES.filter((cave) => cave.activities.length === 2);
    for (const cave of both) {
      expect(cavesForActivity(CAVES, "show-cave")).toContain(cave);
      expect(cavesForActivity(CAVES, "guided-cave")).toContain(cave);
    }
    expect(cavesForActivity(CAVES, "show-cave").length).toBe(
      meta.activities["show-cave"],
    );
    expect(cavesForActivity(CAVES, "guided-cave").length).toBe(
      meta.activities["guided-cave"],
    );
  });

  it("names the two tabs the site shows", () => {
    expect(CAVE_TAB_LABELS["show-cave"]).toBe("Show Caves");
    expect(CAVE_TAB_LABELS["guided-cave"]).toBe("Guided Caves");
  });

  it("gives every published cave a map point and a visit", () => {
    for (const cave of loadCaves()) {
      expect(cave.coordinates).not.toBeNull();
      expect(cave.experiences.length).toBeGreaterThan(0);
      expect(cave.operator.length).toBeGreaterThan(0);
    }
  });

  it("counts countries from the records", () => {
    const counts = caveCountryCounts(CAVES);
    expect(counts.reduce((total, [, value]) => total + value, 0)).toBe(CAVE_COUNT);
    expect(counts[0][1]).toBeGreaterThanOrEqual(counts[counts.length - 1][1]);
  });

  it("summarises access and season from the record only", () => {
    const guided = CAVES.find(
      (cave) => cave.activities.length === 1 && cave.activities[0] === "guided-cave",
    );
    expect(guided).toBeTruthy();
    expect(caveAccessSummary(guided!)).toMatch(/^(Guided|Self-guided)$/);
    expect(caveSeason(guided!).length).toBeGreaterThan(0);
  });
});

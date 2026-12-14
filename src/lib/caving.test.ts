import { describe, expect, it } from "vitest";
import {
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
 *
 * The records ship as their own chunk, so a loader call is asynchronous and
 * the count beside a link comes from the generated meta file.
 */
describe("caving catalogue", () => {
  it("publishes only the verified records", () => {
    const verified = (catalog.caves as { verification: string }[]).filter(
      (cave) => cave.verification === "VERIFIED",
    );
    expect(CAVE_COUNT).toBe(verified.length);
    expect(CAVE_COUNT).toBe(meta.published);
  });

  it("gives each cave one record with one stable page", async () => {
    const caves = await loadCaves();
    const slugs = new Set(caves.map((cave) => cave.slug));
    expect(slugs.size).toBe(caves.length);
    for (const cave of caves) {
      expect((await loadCave(cave.slug))?.id).toBe(cave.id);
    }
  });

  it("lists a cave under both tabs when it offers both activities", async () => {
    const caves = await loadCaves();
    const both = caves.filter((cave) => cave.activities.length === 2);
    for (const cave of both) {
      expect(cavesForActivity(caves, "show-cave")).toContain(cave);
      expect(cavesForActivity(caves, "guided-cave")).toContain(cave);
    }
    expect(cavesForActivity(caves, "show-cave").length).toBe(
      meta.activities["show-cave"],
    );
    expect(cavesForActivity(caves, "guided-cave").length).toBe(
      meta.activities["guided-cave"],
    );
  });

  it("names the two tabs the site shows", () => {
    expect(CAVE_TAB_LABELS["show-cave"]).toBe("Show Caves");
    expect(CAVE_TAB_LABELS["guided-cave"]).toBe("Guided Caves");
  });

  it("gives every published cave a map point and a visit", async () => {
    for (const cave of await loadCaves()) {
      expect(cave.coordinates).not.toBeNull();
      expect(cave.experiences.length).toBeGreaterThan(0);
      expect(cave.operator.length).toBeGreaterThan(0);
    }
  });

  it("counts countries from the records", async () => {
    const caves = await loadCaves();
    const counts = caveCountryCounts(caves);
    expect(counts.reduce((total, [, value]) => total + value, 0)).toBe(CAVE_COUNT);
    expect(counts[0][1]).toBeGreaterThanOrEqual(counts[counts.length - 1][1]);
  });

  it("summarises access and season from the record only", async () => {
    const caves = await loadCaves();
    const guided = caves.find(
      (cave) => cave.activities.length === 1 && cave.activities[0] === "guided-cave",
    );
    expect(guided).toBeTruthy();
    expect(caveAccessSummary(guided!)).toMatch(/^(Guided|Self-guided)$/);
    expect(caveSeason(guided!).length).toBeGreaterThan(0);
  });
});

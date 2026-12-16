import { describe, expect, it } from "vitest";
import {
  RIDING_CATEGORIES,
  TRAILS,
  TRAIL_COUNT,
  difficultyLabel,
  lineSketch,
  loadTrail,
  trailCountFor,
  trailLengthLabel,
  trailLine,
  trailsByArea,
} from "./biking";
import index from "../../data/biking/trails/index.json";
import meta from "../../data/biking/meta.json";

const REGION_MODULES = import.meta.glob<{ trails?: { slug: string }[] }>(
  "../../data/biking/trails/*.json",
  { eager: true, import: "default" },
);
const catalog = {
  trails: index.regions.flatMap((row) => {
    const shard = REGION_MODULES[`../../data/biking/trails/${row.file}`];
    if (!shard) throw new Error(`missing region file ${row.file}`);
    return shard.trails ?? [];
  }),
};

/**
 * The biking catalogue the app serves. The data gate proves the records are
 * honest; these tests prove the app reads the same records and that a trail is
 * always a whole trail with its own line.
 */
describe("biking catalogue", () => {
  it("publishes every built trail and no other", () => {
    expect(TRAIL_COUNT).toBe(catalog.trails.length);
    expect(TRAIL_COUNT).toBe(meta.published);
  });

  it("gives each trail one stable page", () => {
    const slugs = new Set(TRAILS.map((trail) => trail.slug));
    expect(slugs.size).toBe(TRAILS.length);
    for (const trail of TRAILS) {
      expect(loadTrail(trail.slug)?.id).toBe(trail.id);
    }
  });

  it("gives every trail a line and a start at its first point", () => {
    for (const trail of TRAILS) {
      const line = trailLine(trail);
      expect(line, trail.id).not.toBeNull();
      expect(line!.length).toBeGreaterThanOrEqual(2);
      expect(line![0][0]).toBeCloseTo(trail.start.lon, 5);
      expect(line![0][1]).toBeCloseTo(trail.start.lat, 5);
    }
  });

  it("names the riding area and the source of every trail", () => {
    for (const trail of TRAILS) {
      expect(trail.parentArea.length).toBeGreaterThan(0);
      expect(trail.source.name.length).toBeGreaterThan(0);
      expect(trail.source.licence.length).toBeGreaterThan(0);
      expect(trail.activities).toContain("mountain-biking");
    }
  });

  it("prints the difficulty and length from the record", () => {
    const rated = TRAILS.find((trail) => trail.difficulty);
    expect(rated).toBeTruthy();
    expect(difficultyLabel(rated!)).toMatch(/^(MTB scale|IMBA) \d$/);
    expect(trailLengthLabel(rated!)).toMatch(/^\d+\.\d km$/);
  });

  it("keeps the three riding categories in the group", () => {
    expect(RIDING_CATEGORIES.map((entry) => entry.label)).toEqual([
      "Mountain Biking",
      "Gravel Cycling",
      "Road Cycling",
    ]);
    expect(trailCountFor("mountain-biking")).toBe(TRAIL_COUNT);
    expect(trailCountFor("gravel-cycling")).toBe(0);
    expect(trailCountFor("road-cycling")).toBe(0);
  });

  it("groups every trail under one riding area", () => {
    const groups = trailsByArea(TRAILS);
    expect(groups.reduce((total, group) => total + group.trails.length, 0)).toBe(
      TRAIL_COUNT,
    );
  });

  it("draws a sketch path from a stored line", () => {
    const trail = TRAILS[0];
    const path = lineSketch(trailLine(trail)!);
    expect(path.startsWith("M")).toBe(true);
    expect(path).toContain("L");
  });
});

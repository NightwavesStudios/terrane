import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { caveSlug } from "../lib/caves";
import { climbingSpotSlug } from "../lib/climbingSpots";
import { DISCIPLINE_LISTS } from "./disciplineLists";

type RawSpot = [name: string, key: string, ...rest: unknown[]];
type RawCave = [name: string, key: string, ...rest: unknown[]];

function rowsIn(directory: string): unknown[][] {
  return readdirSync(path.join(process.cwd(), "data", directory))
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) =>
      JSON.parse(
        readFileSync(path.join(process.cwd(), "data", directory, file), "utf8"),
      ),
    );
}

const spotSlugs = new Set(
  (rowsIn("climbing-spots") as RawSpot[]).map((row) =>
    climbingSpotSlug(row[0], row[1]),
  ),
);
const caveSlugs = new Set(
  (rowsIn("caves") as (RawCave & {
    19: string;
    21: string | null;
  })[]).map((row) => caveSlug(row[21] || row[0], row[19])),
);

describe("discipline discovery lists", () => {
  it("points every entry at a real catalogue record", () => {
    for (const list of DISCIPLINE_LISTS) {
      for (const entry of list.entries) {
        const known = entry.kind === "cave" ? caveSlugs : spotSlugs;
        expect(known.has(entry.slug), `${list.id}: ${entry.name}`).toBe(true);
      }
    }
  });

  it("keeps ids and entries unique", () => {
    const ids = new Set<string>();
    for (const list of DISCIPLINE_LISTS) {
      expect(ids.has(list.id), list.id).toBe(false);
      ids.add(list.id);
      expect(list.entries.length).toBeGreaterThanOrEqual(4);
      const seen = new Set<string>();
      for (const entry of list.entries) {
        const key = `${entry.kind}:${entry.slug}`;
        expect(seen.has(key), `${list.id}: ${entry.name}`).toBe(false);
        seen.add(key);
      }
    }
  });
});

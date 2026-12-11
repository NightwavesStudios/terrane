import { describe, expect, it } from "vitest";
import verification from "../../public/data/verification.json";
import alpineCatalog from "../data/alpine/catalog.json";
import ferrataCatalog from "../data/ferrata/catalog.json";
import { CATALOGUE_COUNTS, CLIMBING_LAYER_COUNTS } from "./catalogueCounts";

describe("catalogue counts", () => {
  it("counts the climbing layers the globe draws", () => {
    expect(CLIMBING_LAYER_COUNTS.ferrata).toBe(ferrataCatalog.count);
    expect(CLIMBING_LAYER_COUNTS.alpine).toBe(alpineCatalog.count);
    expect(CATALOGUE_COUNTS.climbing).toBe(
      CLIMBING_LAYER_COUNTS.mapPoints +
        CLIMBING_LAYER_COUNTS.ferrata +
        CLIMBING_LAYER_COUNTS.alpine,
    );
    expect(CATALOGUE_COUNTS.total).toBe(CATALOGUE_COUNTS.climbing);
  });

  it("keeps the climbing manifest set equal to its own count", () => {
    expect(verification.verified.climbing.length).toBe(
      verification.counts.climbing.verified,
    );
  });
});

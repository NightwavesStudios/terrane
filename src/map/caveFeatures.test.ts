import { describe, expect, it } from "vitest";
import type { Cave } from "../lib/caves";
import { buildCaveFeatures } from "./caveFeatures";

function cave(overrides: Partial<Cave> = {}): Cave {
  return {
    slug: "eisensteinhohle-n123456",
    name: "Eisensteinhöhle",
    key: "n123456",
    country: "Austria",
    lat: 47.8305679,
    lon: 16.143425,
    elevationM: 410,
    description: null,
    altNames: [],
    website: null,
    wikipedia: null,
    wikidata: null,
    wikipediaUrl: null,
    wikidataUrl: null,
    osmUrl: "https://www.openstreetmap.org/node/123456",
    osmSearchUrl: "https://www.openstreetmap.org/search?query=Eisensteinh%C3%B6hle",
    osmType: "node",
    osmId: 123456,
    searchText: "eisensteinhöhle austria",
    ...overrides,
  };
}

describe("cave globe features", () => {
  it("uses lon, lat order and keeps the stable slug", () => {
    const [feature] = buildCaveFeatures([cave()]);
    expect(feature.type).toBe("Feature");
    expect(feature.geometry.coordinates).toEqual([16.143425, 47.8305679]);
    expect(feature.properties.slug).toBe("eisensteinhohle-n123456");
    expect(feature.properties.country).toBe("Austria");
  });

  it("leaves an entrance with a non-finite coordinate off the globe", () => {
    expect(buildCaveFeatures([cave({ lat: Number.NaN })])).toEqual([]);
    expect(buildCaveFeatures([cave({ lon: 200 })])).toEqual([]);
  });
});

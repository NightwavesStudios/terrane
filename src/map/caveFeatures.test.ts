import { describe, expect, it } from "vitest";
import type { Cave, CaveSystem } from "../lib/caves";
import { buildCaveFeatures } from "./caveFeatures";

function entrance(overrides: Partial<Cave> = {}): Cave {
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
    osmSearchUrl:
      "https://www.openstreetmap.org/search?query=Eisensteinh%C3%B6hle",
    osmType: "node",
    osmId: 123456,
    operator: null,
    openingHours: null,
    phone: null,
    address: null,
    wheelchair: null,
    capacity: null,
    systemKey: "n123456",
    systemBuckets: [0],
    systemName: "Eisensteinhöhle",
    searchText: "eisensteinhöhle austria",
    ...overrides,
  };
}

function caveSystem(overrides: Partial<CaveSystem> = {}): CaveSystem {
  const primary = entrance();
  return {
    key: "n123456",
    slug: "eisensteinhohle-n123456",
    name: "Eisensteinhöhle",
    country: "Austria",
    lat: 47.8305679,
    lon: 16.143425,
    elevationM: 410,
    primary,
    entrances: [primary],
    searchText: "eisensteinhöhle austria",
    ...overrides,
  };
}

describe("cave globe features", () => {
  it("uses lon, lat order and keeps the cave slug and entrance count", () => {
    const [feature] = buildCaveFeatures([caveSystem()]);
    expect(feature.type).toBe("Feature");
    expect(feature.geometry.coordinates).toEqual([16.143425, 47.8305679]);
    expect(feature.properties.slug).toBe("eisensteinhohle-n123456");
    expect(feature.properties.country).toBe("Austria");
    expect(feature.properties.entrances).toBe(1);
  });

  it("carries every entrance of a multi-entrance cave on one feature", () => {
    const primary = entrance();
    const second = entrance({
      slug: "eisensteinhohle-2-n654321",
      name: "Eisensteinhöhle 2",
      key: "n654321",
      lat: 47.831,
    });
    const features = buildCaveFeatures([
      caveSystem({ entrances: [primary, second] }),
    ]);
    expect(features).toHaveLength(1);
    expect(features[0].properties.entrances).toBe(2);
  });

  it("leaves a cave with a non-finite coordinate off the globe", () => {
    expect(buildCaveFeatures([caveSystem({ lat: Number.NaN })])).toEqual([]);
    expect(buildCaveFeatures([caveSystem({ lon: 200 })])).toEqual([]);
  });
});

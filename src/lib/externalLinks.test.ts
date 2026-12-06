import { describe, expect, it } from "vitest";
import {
  mountainProjectSearchUrl,
  recreationSearchUrl,
  wikipediaSearchUrl,
} from "./externalLinks";

describe("external destination search links", () => {
  it("encodes a Wikipedia name search", () => {
    expect(wikipediaSearchUrl("Mount Rainier")).toBe(
      "https://en.wikipedia.org/w/index.php?search=Mount%20Rainier",
    );
    expect(wikipediaSearchUrl("  ")).toBeNull();
  });

  it("encodes a Mountain Project name search", () => {
    expect(mountainProjectSearchUrl("Index Town Wall")).toBe(
      "https://www.mountainproject.com/search?q=Index%20Town%20Wall",
    );
  });

  it("only offers Recreation.gov for United States records", () => {
    expect(recreationSearchUrl("Mount Rainier", "United States")).toBe(
      "https://www.recreation.gov/search?q=Mount%20Rainier",
    );
    expect(recreationSearchUrl("Mount Rainier", "USA")).toBe(
      "https://www.recreation.gov/search?q=Mount%20Rainier",
    );
    expect(recreationSearchUrl("Ben Nevis", "United Kingdom")).toBeNull();
    expect(recreationSearchUrl("Mount Rainier", null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { trailProjectLinks } from "./trailProjects";

describe("trail project links", () => {
  it("links hiking and backpacking to Hiking Project", () => {
    const links = trailProjectLinks(["hiking", "backpacking"], "Bear Peak");
    expect(links).toHaveLength(1);
    expect(links[0].href).toBe(
      "https://www.hikingproject.com/search?q=Bear%20Peak",
    );
    expect(links[0].note).toContain("Hiking Project");
  });

  it("routes mountain biking and trail running to their own projects", () => {
    expect(
      trailProjectLinks(["mountain-biking"], "Downieville Downhill")[0].href,
    ).toContain("mtbproject.com");
    expect(
      trailProjectLinks(["trail-running"], "Bear Peak")[0].href,
    ).toContain("trailrunproject.com");
  });

  it("includes legacy ski ids and modern skiing in Powder Project", () => {
    const legacy = trailProjectLinks(["alpine-skiing"], "Ruby Mountains");
    const modern = trailProjectLinks(["skiing", "ski-touring"], "Ruby Mountains");
    expect(legacy[0].href).toContain("powderproject.com");
    expect(modern[0].href).toBe(legacy[0].href);
    expect(modern).toHaveLength(1);
  });

  it("does not invent a project for climbing or paddling", () => {
    expect(trailProjectLinks(["sport-climbing"], "Index Town Wall")).toEqual([]);
    expect(trailProjectLinks(["kayaking"], "Grand Canyon")).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  ADVENTURE_PROJECTS_SOURCES,
  collectAdventureProjectSource,
  coverageCells,
  dedupeAdventureProjectRecords,
  endpointUrl,
  normalizeAdventureProjectRecord,
  redactedUrl,
  requestAdventureProjects,
  sourceById,
} from "./adventure-projects.mjs";

const fetchedAt = "2026-12-07T00:00:00.000Z";

describe("Adventure Projects endpoint adapters", () => {
  it("builds the documented Mountain Project endpoint", () => {
    const source = sourceById("mountain-project");
    expect(
      endpointUrl(source, {
        lat: 40.0274,
        lon: -105.2519,
        maxDistance: 10,
        maxResults: 1,
      }),
    ).toBe(
      "https://www.mountainproject.com/data/get-routes-for-lat-lon?lat=40.0274&lon=-105.2519&maxDistance=10&maxResults=1",
    );
  });

  it("never puts a key in a committed report URL", () => {
    const source = sourceById("hiking-project");
    const url = endpointUrl(source, {
      lat: 1,
      lon: 2,
      key: "private-key",
    });
    expect(url).toContain("key=private-key");
    expect(redactedUrl(url)).toContain("key=REDACTED");
  });

  it("covers the five named sources exactly once", () => {
    expect(ADVENTURE_PROJECTS_SOURCES.map((source) => source.id)).toEqual([
      "mountain-project",
      "mtb-project",
      "powder-project",
      "hiking-project",
      "trail-run-project",
    ]);
  });

  it("turns a trail response into a source-only activity record", () => {
    const source = sourceById("hiking-project");
    const result = normalizeAdventureProjectRecord(
      source,
      {
        id: 7000130,
        name: "Bear Peak Out and Back",
        type: "Trail",
        latitude: 39.9603,
        longitude: -105.2957,
        location: "Boulder, CO",
        url: "https://www.hikingproject.com/trail/7000130/bear-peak-out-and-back",
        summary: "A sustained climb to a Boulder skyline summit.",
      },
      { fetchedAt },
    );
    expect(result.record).toMatchObject({
      slug: "hike-7000130",
      name: "Bear Peak Out and Back",
      activities: ["hiking"],
      country: "Unknown",
      region: "Boulder, CO",
      lat: 39.9603,
      lon: -105.2957,
      checkedAt: "2026-12-07",
    });
    expect(result.record.sources[0]).toMatchObject({
      label: "Hiking Project",
      kind: "reference",
    });
    expect(result.record.adventureProjects).toMatchObject({
      source: "hiking-project",
      sourceId: "7000130",
    });
  });

  it("maps Mountain Project route types and rejects an untyped route", () => {
    const source = sourceById("mountain-project");
    const result = normalizeAdventureProjectRecord(
      source,
      {
        id: 105938018,
        name: "Upper Refuse",
        type: "Trad",
        latitude: 44.0622,
        longitude: -71.16582,
        url: "https://www.mountainproject.com/route/105938018/upper-refuse",
      },
      { fetchedAt },
    );
    expect(result.record.activities).toEqual(["trad-climbing"]);
    expect(
      normalizeAdventureProjectRecord(
        source,
        {
          id: 1,
          name: "Unknown",
          type: "Aid",
          latitude: 1,
          longitude: 1,
          url: "https://www.mountainproject.com/route/1/unknown",
        },
        { fetchedAt },
      ),
    ).toEqual({ error: "unsupported_activity_type" });
  });

  it("rejects a record with no exact source URL rather than inventing one", () => {
    const source = sourceById("mtb-project");
    const result = normalizeAdventureProjectRecord(
      source,
      {
        id: 99,
        name: "Example Trail",
        type: "Trail",
        latitude: 1,
        longitude: 1,
      },
      { fetchedAt },
    );
    expect(result).toEqual({ error: "missing_or_invalid_source_url" });
  });

  it("deduplicates only an exact source URL or the same name at 50 m", () => {
    const record = {
      slug: "hike-1",
      name: "Bear Peak",
      activities: ["hiking"],
      lat: 39.96,
      lon: -105.29,
      sources: [{ url: "https://www.hikingproject.com/trail/1/bear-peak" }],
    };
    const exact = dedupeAdventureProjectRecords(
      [record],
      [
        {
          slug: "existing",
          name: "Another name",
          activities: ["hiking"],
          lat: 0,
          lon: 0,
          sources: [{ url: "https://www.hikingproject.com/trail/1/bear-peak" }],
        },
      ],
    );
    expect(exact.accepted).toHaveLength(0);
    expect(exact.duplicates[0].duplicateOf).toBe("existing");

    const nearby = dedupeAdventureProjectRecords(
      [record],
      [
        {
          slug: "nearby",
          name: "Bear Peak",
          activities: ["hiking"],
          lat: 39.9601,
          lon: -105.2901,
          sources: [{ url: "https://example.com/a-different-record" }],
        },
      ],
    );
    expect(nearby.accepted).toHaveLength(0);
    expect(nearby.duplicates[0].duplicateOf).toBe("nearby");

    const distinct = dedupeAdventureProjectRecords(
      [record],
      [
        {
          slug: "distinct",
          name: "Bear Peak",
          activities: ["hiking"],
          lat: 39.97,
          lon: -105.29,
          sources: [{ url: "https://example.com/another-record" }],
        },
      ],
    );
    expect(distinct.accepted).toHaveLength(1);
  });

  it("collects a keyed page without inventing fields", async () => {
    const source = sourceById("mtb-project");
    const result = await collectAdventureProjectSource(source, {
      key: "test-key",
      cells: [{ lat: 40, lon: -105, radiusMiles: 200 }],
      fetchPage: async () => ({
        payload: {
          trails: [
            {
              id: 99,
              name: "Example Ridge Trail",
              type: "Trail",
              latitude: 40.1,
              longitude: -105.2,
              location: "Colorado",
              url: "https://www.mtbproject.com/trail/99/example-ridge-trail",
            },
          ],
        },
      }),
    });
    expect(result.status).toBe("available");
    expect(result.requests).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      slug: "mtb-99",
      activities: ["mountain-biking"],
      country: "Unknown",
    });
  });

  it("does not call the API without a key", async () => {
    const page = vi.fn();
    const result = await collectAdventureProjectSource(
      sourceById("trail-run-project"),
      { key: null, fetchPage: page },
    );
    expect(result.status).toBe("credential-required");
    expect(page).not.toHaveBeenCalled();
  });

  it("records a 403 response with no cookie or key material", async () => {
    const source = sourceById("powder-project");
    const result = await requestAdventureProjects(source, {
      lat: 1,
      lon: 2,
      key: "secret-key",
      fetchImpl: async () =>
        new Response('{\n    "success": 0,\n    "message": "Invalid Key"\n}', {
          status: 403,
          headers: {
            "content-type": "application/json",
            "set-cookie": "session=secret",
          },
        }),
    });
    expect(result.access).toBe("credential-required");
    expect(result.response.status).toBe(403);
    expect(result.response.headers["content-type"]).toBe("application/json");
    expect(result.response.headers).not.toHaveProperty("set-cookie");
    expect(result.request.url).not.toContain("secret-key");
    expect(result.response.body).toContain('"Invalid Key"');
  });

  it("builds a global grid with positive coverage", () => {
    const cells = coverageCells({ step: 4 });
    expect(cells.length).toBeGreaterThan(4_000);
    expect(cells[0].lat).toBe(-88);
    expect(cells[0].lon).toBe(-178);
  });
});

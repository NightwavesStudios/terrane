import { describe, expect, it } from "vitest";
import {
  DISCIPLINE_TAXONOMY,
  PLACE_TYPES,
  PLACE_TYPE_BY_ID,
} from "../data/placeTaxonomy";
import {
  canTransitionPublication,
  independentSourceCount,
  placeReviewState,
  validatePlace,
} from "./placeModel";
import type { PlaceEntity, PlaceSource } from "../types/place";

function source(overrides: Partial<PlaceSource> = {}): PlaceSource {
  return {
    id: "wikidata",
    publisher: "Wikidata",
    url: "https://www.wikidata.org/wiki/Q1",
    license: "CC0-1.0",
    recordId: "Q1",
    checkedAt: "2026-11-30",
    independenceKey: "wikidata:Q1",
    ...overrides,
  };
}

function place(overrides: Partial<PlaceEntity> = {}): PlaceEntity {
  return {
    id: "example-mountain",
    name: "Example Mountain",
    aliases: [],
    type: "mountain",
    disciplines: ["mountaineering", "hiking"],
    identityKind: "place",
    geometry: { type: "Point", coordinates: [8.5, 46.5] },
    country: "Switzerland",
    countryCode: "CH",
    regionPath: ["Valais"],
    parents: [],
    sources: [source()],
    access: { status: "unknown", sourceIds: [], summary: "Access not established." },
    verification: {
      level: "source_supported",
      evidenceSourceIds: ["wikidata"],
      humanReviewed: false,
      automatedChecks: ["coordinates_in_range"],
    },
    freshness: { checkedAt: "2026-11-30", reviewDueAt: "2027-11-30" },
    publication: { status: "awaiting_review" },
    sensitivity: { flags: [], suppressExactLocation: false },
    attributes: { mountain: { elevationM: 2500 } },
    unknownFields: ["prominenceM"],
    ...overrides,
  };
}

describe("shared place taxonomy", () => {
  it("keeps type ids unique and every type inside one family", () => {
    const ids = PLACE_TYPES.map((definition) => definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const definition of PLACE_TYPES) {
      expect(definition.disciplines).toContain(definition.family);
      expect(definition.geometry.length).toBeGreaterThan(0);
      expect(definition.requires.length).toBeGreaterThan(0);
      expect(PLACE_TYPE_BY_ID.get(definition.id)).toBe(definition);
    }
  });

  it("keeps mountains, summits and objectives as different identities", () => {
    expect(PLACE_TYPE_BY_ID.get("mountain")?.identityKind).toBe("place");
    expect(PLACE_TYPE_BY_ID.get("summit")?.identityKind).toBe("summit");
    expect(PLACE_TYPE_BY_ID.get("scramble_route")?.identityKind).toBe(
      "objective",
    );
    expect(PLACE_TYPE_BY_ID.get("cave_entrance")?.identityKind).toBe(
      "entrance",
    );
    expect(PLACE_TYPE_BY_ID.get("trailhead")?.identityKind).toBe("access");
    expect(PLACE_TYPE_BY_ID.get("trail_section")?.identityKind).toBe("section");
  });

  it("separates campsites from campgrounds and trails from their sections", () => {
    expect(PLACE_TYPE_BY_ID.get("campsite")?.identityKind).not.toBe(
      PLACE_TYPE_BY_ID.get("campground")?.identityKind,
    );
    expect(PLACE_TYPE_BY_ID.get("trail_system")?.identityKind).toBe("area");
    expect(PLACE_TYPE_BY_ID.get("trail_section")?.identityKind).toBe("section");
    expect(PLACE_TYPE_BY_ID.get("river_section")?.identityKind).toBe("section");
    expect(PLACE_TYPE_BY_ID.get("water_access_point")?.identityKind).toBe(
      "access",
    );
  });

  it("covers every discipline named in the brief", () => {
    expect(DISCIPLINE_TAXONOMY.map((entry) => entry.id).sort()).toEqual([
      "camping",
      "caving",
      "climbing",
      "hiking",
      "mountaineering",
      "natural_landmark",
      "water",
    ]);
  });
});

describe("shared place validation", () => {
  it("accepts a sourced awaiting-review mountain", () => {
    expect(validatePlace(place())).toEqual([]);
  });

  it("refuses publication without human review", () => {
    const issues = validatePlace(
      place({ publication: { status: "published" } }),
    );
    expect(issues.map((issue) => issue.code)).toContain(
      "publication_requires_review",
    );
  });

  it("allows a source-audited register publication without per-record human review", () => {
    expect(
      validatePlace(
        place({
          publication: {
            status: "published",
            reviewMode: "source_audit",
            approvedBy: "Register owner",
            auditReportId: "source-audit:wikidata",
            sampleSize: 25,
          },
          verification: {
            level: "source_supported",
            evidenceSourceIds: ["wikidata"],
            humanReviewed: false,
            reviewer: "Register owner",
            reviewedAt: "2026-11-30",
            automatedChecks: ["sample_check"],
          },
        }),
      ),
    ).toEqual([]);
  });

  it("requires an audit report and sample in source-audit mode", () => {
    const codes = validatePlace(
      place({
        publication: {
          status: "published",
          reviewMode: "source_audit",
          sampleSize: 24,
        },
        verification: {
          level: "source_supported",
          evidenceSourceIds: ["wikidata"],
          humanReviewed: false,
          automatedChecks: [],
        },
      }),
    ).map((issue) => issue.code);
    expect(codes).toContain("publication_requires_source_owner");
    expect(codes).toContain("publication_requires_audit_report");
    expect(codes).toContain("publication_requires_sample");
    expect(codes).not.toContain("publication_requires_review");
  });

  it("allows a published place only after review, verification and a checked source", () => {
    expect(
      validatePlace(
        place({
          publication: { status: "published" },
          verification: {
            level: "human_reviewed",
            evidenceSourceIds: ["wikidata"],
            humanReviewed: true,
            reviewer: "editor",
            reviewedAt: "2026-11-30",
            automatedChecks: ["coordinates_in_range"],
          },
        }),
      ),
    ).toEqual([]);
  });

  it("rejects invalid coordinates and unclosed polygon rings", () => {
    expect(
      validatePlace(
        place({ geometry: { type: "Point", coordinates: [200, 95] } }),
      ).map((issue) => issue.code),
    ).toContain("invalid_geometry");

    expect(
      validatePlace(
        place({
          type: "lake",
          disciplines: ["natural_landmark"],
          identityKind: "place",
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
              ],
            ],
          },
        }),
      ).map((issue) => issue.code),
    ).toContain("unclosed_ring");
  });

  it("rejects a parent that is the place itself and unknown evidence", () => {
    const issues = validatePlace(
      place({
        parents: [{ id: "example-mountain", relationship: "parent" }],
        verification: {
          level: "source_supported",
          evidenceSourceIds: ["missing"],
          humanReviewed: false,
          automatedChecks: [],
        },
      }),
    );
    expect(issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(["self_parent", "unknown_evidence_source"]),
    );
  });

  it("requires a summary for a sensitive place but never treats unknown as open", () => {
    const issues = validatePlace(
      place({
        publication: { status: "published" },
        verification: {
          level: "human_reviewed",
          evidenceSourceIds: ["wikidata"],
          humanReviewed: true,
          automatedChecks: [],
        },
        access: { status: "sensitive", sourceIds: [], summary: "" },
        sensitivity: { flags: ["nesting"], suppressExactLocation: true },
      }),
    );
    expect(issues.map((issue) => issue.code)).toContain(
      "sensitive_place_needs_note",
    );
    expect(place().access.status).toBe("unknown");
  });
});

describe("shared source and publication rules", () => {
  it("does not count mirrors of one upstream record as independent evidence", () => {
    expect(
      independentSourceCount([
        source(),
        source({ id: "mirror", url: "https://example.com/mirror", publisher: "Mirror" }),
        source({
          id: "osm",
          publisher: "OpenStreetMap",
          independenceKey: "osm:node/1",
          url: "https://www.openstreetmap.org/node/1",
          license: "ODbL-1.0",
        }),
      ]),
    ).toBe(2);
  });

  it("never allows candidate to skip review and become published", () => {
    expect(canTransitionPublication("candidate", "published")).toBe(false);
    expect(canTransitionPublication("candidate", "normalized")).toBe(true);
    expect(canTransitionPublication("awaiting_review", "approved")).toBe(true);
    expect(canTransitionPublication("approved", "published")).toBe(true);
    expect(canTransitionPublication("published", "retired")).toBe(true);
  });

  it("computes review state from the due date without claiming accuracy", () => {
    const now = new Date("2026-11-30T00:00:00Z");
    expect(placeReviewState(undefined, now)).toBe("unknown");
    expect(placeReviewState("2026-12-31", now)).toBe("current");
    expect(placeReviewState("2026-11-29", now)).toBe("due");
    expect(placeReviewState("2026-10-01", now)).toBe("overdue");
  });
});

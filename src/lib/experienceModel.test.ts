import { describe, expect, it } from "vitest";
import {
  canTransitionExperience,
  experienceIndependentSourceCount,
  validateExperience,
} from "./experienceModel";
import type { Experience } from "../types/experience";

function baseExperience(overrides: Partial<Experience> = {}): Experience {
  return {
    id: "peak:test-peak",
    name: "Test Peak",
    kind: "destination",
    type: "summit_objective",
    activities: ["hiking", "mountaineering"],
    summary: "A test summit.",
    primaryPlace: { kind: "peak", id: "test-peak", name: "Test Peak" },
    associatedPlaces: [],
    routes: [],
    accessPoints: [],
    location: { lat: 39.1, lon: -106.2 },
    country: "United States",
    regionPath: ["Colorado"],
    sources: [
      {
        id: "source:test",
        publisher: "Test register",
        url: "https://example.com/test-peak",
        license: "CC0",
        checkedAt: "2026-11-30",
        independenceKey: "test-register",
      },
    ],
    verification: {
      level: "source_supported",
      evidenceSourceIds: ["source:test"],
      reviewMode: "source_audit",
      humanReviewed: false,
      reviewer: "Test register owner",
      reviewedAt: "2026-11-30",
      sampleSize: 25,
      auditReportId: "experience-audit:test",
      automatedChecks: ["coordinates-in-range", "source-url-present"],
    },
    publication: {
      status: "published",
      approvedBy: "Terrane catalogue",
      approvedAt: "2026-11-30",
    },
    freshness: { checkedAt: "2026-11-30" },
    quality: {
      destinationRelevance: "high",
      sourceCount: 1,
      hasGeometry: false,
      accessEvidence: false,
      score: 70,
    },
    canonicalUrl: "/peaks/test-peak",
    unknownFields: [],
    ...overrides,
  };
}

describe("validateExperience", () => {
  it("accepts a source-audited published destination", () => {
    expect(validateExperience(baseExperience())).toEqual([]);
  });

  it("requires an audit report and a 25-record sample for source-audit publication", () => {
    const codes = validateExperience(
      baseExperience({
        verification: {
          ...baseExperience().verification,
          sampleSize: 24,
          auditReportId: "  ",
        },
      }),
    ).map((entry) => entry.code);

    expect(codes).toContain("publication_requires_audit_report");
    expect(codes).toContain("publication_requires_sample");
    expect(codes).not.toContain("publication_requires_human_review");
  });

  it("still requires a per-record reviewer in human-review mode", () => {
    const codes = validateExperience(
      baseExperience({
        verification: {
          ...baseExperience().verification,
          reviewMode: "human",
          humanReviewed: false,
        },
      }),
    ).map((entry) => entry.code);

    expect(codes).toContain("publication_requires_human_review");
    expect(codes).not.toContain("publication_requires_audit_report");
  });

  it("accepts a human-reviewed record without source-audit fields", () => {
    const experience = baseExperience();
    delete experience.verification.auditReportId;
    delete experience.verification.sampleSize;
    const reviewed = {
      ...experience,
      verification: {
        ...experience.verification,
        reviewMode: "human" as const,
        humanReviewed: true,
      },
    };
    expect(validateExperience(reviewed)).toEqual([]);
  });

  it("blocks an inactive type from publication without blocking the candidate", () => {
    const experience = baseExperience({ type: "day_hike" });
    delete experience.primaryPlace;
    expect(
      validateExperience({
        ...experience,
        publication: { status: "candidate" },
      }).map((entry) => entry.code),
    ).not.toContain("inactive_type");
    expect(
      validateExperience(experience).map((entry) => entry.code),
    ).toContain("inactive_type");
  });

  it("rejects a published record with no checked source", () => {
    const experience = baseExperience();
    const codes = validateExperience({
      ...experience,
      sources: [{ ...experience.sources[0], checkedAt: undefined }],
    }).map((entry) => entry.code);
    expect(codes).toContain("publication_requires_checked_source");
  });

  it("requires pieces for an itinerary", () => {
    const codes = validateExperience(
      baseExperience({
        kind: "itinerary",
        primaryPlace: undefined,
      }),
    ).map((entry) => entry.code);
    expect(codes).toContain("incomplete_itinerary");
    expect(codes).not.toContain("missing_primary_place");
  });

  it("rejects a destination without a primary place", () => {
    const codes = validateExperience(
      baseExperience({ primaryPlace: undefined }),
    ).map((entry) => entry.code);
    expect(codes).toContain("missing_primary_place");
  });

  it("checks geometry ranges and ring closure", () => {
    const codes = validateExperience(
      baseExperience({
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
    ).map((entry) => entry.code);
    expect(codes).toContain("invalid_geometry");
  });

  it("counts independent sources rather than source rows", () => {
    const experience = baseExperience();
    const copy = {
      ...experience.sources[0],
      id: "source:copy",
      publisher: "Mirror",
      independenceKey: "test-register",
    };
    expect(
      experienceIndependentSourceCount({
        ...experience,
        sources: [experience.sources[0], copy],
      }),
    ).toBe(1);
  });
});

describe("canTransitionExperience", () => {
  it("never allows candidate-to-published directly", () => {
    expect(canTransitionExperience("candidate", "published")).toBe(false);
    expect(canTransitionExperience("candidate", "audited")).toBe(true);
    expect(canTransitionExperience("approved", "published")).toBe(true);
    expect(canTransitionExperience("published", "needs_review")).toBe(true);
    expect(canTransitionExperience("retired", "published")).toBe(false);
  });
});

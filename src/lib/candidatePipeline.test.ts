import { describe, expect, it } from "vitest";
import {
  buildCandidate,
  canTransitionCandidate,
  candidatePublicationIssues,
  candidateToPlace,
  findKnownMatches,
  normalizeCandidate,
  queueCandidate,
  runCandidateChecks,
} from "./candidatePipeline";
import type { Candidate, CandidateInput, KnownIdentity } from "../types/candidate";
import type { PlaceSource } from "../types/place";

const checkedAt = "2026-11-30";

function source(overrides: Partial<PlaceSource> = {}): PlaceSource {
  return {
    id: "wikidata",
    publisher: "Wikidata",
    url: "https://www.wikidata.org/wiki/Q1",
    license: "CC0-1.0",
    recordId: "Q1",
    checkedAt,
    independenceKey: "wikidata:Q1",
    ...overrides,
  };
}

function input(overrides: Partial<CandidateInput> = {}): CandidateInput {
  return {
    name: "  Example   Mountain ",
    discipline: "mountaineering",
    subtype: "mountain",
    geometry: { type: "Point", coordinates: [8.5, 46.5] },
    country: "Switzerland",
    countryCode: "ch",
    regionPath: [" Valais "],
    sources: [
      source(),
      source({
        id: "osm",
        publisher: "OpenStreetMap",
        url: "https://www.openstreetmap.org/node/1",
        license: "ODbL-1.0",
        recordId: "1",
        independenceKey: "osm:node/1",
      }),
    ],
    discoverySourceId: "wikidata",
    identityConfidence: "high",
    locationConfidence: "high",
    destinationRelevance: "high",
    licensingStatus: "clear",
    ...overrides,
  };
}

function checked(overrides: Partial<CandidateInput> = {}, known: KnownIdentity[] = []): Candidate {
  const discovered = buildCandidate(input(overrides), "candidate-1", new Date("2026-11-30T00:00:00Z"));
  return runCandidateChecks(normalizeCandidate(discovered), known);
}

describe("candidate pipeline", () => {
  it("normalizes names, aliases, identity and source fields", () => {
    const candidate = normalizeCandidate(
      buildCandidate(
        input({ aliases: ["Example Mountain", " Example  Mountain ", "Example Peak"] }),
        "candidate-1",
        new Date("2026-11-30T00:00:00Z"),
      ),
    );
    expect(candidate.status).toBe("normalized");
    expect(candidate.name).toBe("Example Mountain");
    expect(candidate.proposedId).toBe("example-mountain");
    expect(candidate.aliases).toEqual(["Example Peak"]);
    expect(candidate.countryCode).toBe("CH");
    expect(candidate.regionPath).toEqual(["Valais"]);
    expect(candidate.history.map((entry) => entry.status)).toEqual([
      "discovered",
      "normalized",
    ]);
  });

  it("passes a well-sourced candidate into human review without approving it", () => {
    const candidate = checked();
    expect(candidate.checks.some((entry) => entry.status === "fail")).toBe(false);
    expect(candidate.status).toBe("checks_passed");
    expect(candidate.duplicateStatus).toBe("none");
    expect(candidate.score).toBeGreaterThanOrEqual(70);
    const queued = queueCandidate(candidate);
    expect(queued.status).toBe("awaiting_review");
    expect(queued.review).toBeUndefined();
  });

  it("hard-rejects a confirmed source duplicate and never publishes it", () => {
    const known: KnownIdentity[] = [
      {
        id: "existing-mountain",
        name: "Existing Mountain",
        country: "Switzerland",
        lat: 46.5,
        lon: 8.5,
        sourceKeys: ["wikidata:Q1:Q1"],
      },
    ];
    const candidate = checked({}, known);
    expect(candidate.duplicateStatus).toBe("confirmed");
    expect(candidate.status).toBe("rejected");
    expect(candidate.rejectionReasons.length).toBeGreaterThan(0);
    expect(candidatePublicationIssues(candidate)).toContain(
      "Only an approved candidate can be published.",
    );
  });

  it("proposes a nearby same-name match without auto-merging it", () => {
    const candidate = checked();
    const matches = findKnownMatches(candidate, [
      {
        id: "other-identity",
        name: "Example Mountain",
        country: "Switzerland",
        lat: 46.501,
        lon: 8.501,
      },
    ]);
    expect(matches.map((match) => match.id)).toEqual(["other-identity"]);
    expect(candidate.duplicateStatus).toBe("none");
  });

  it("rejects invalid geometry, clear licensing gaps and missing countries", () => {
    const candidate = checked({
      geometry: { type: "Point", coordinates: [200, 95] },
      licensingStatus: "blocked",
      country: "",
    });
    expect(candidate.status).toBe("rejected");
    expect(candidate.checks.map((entry) => `${entry.id}:${entry.status}`)).toEqual(
      expect.arrayContaining([
        "geometry:fail",
        "country:fail",
        "licence:fail",
      ]),
    );
  });

  it("requires a named human approval before the publish gate opens", () => {
    const awaiting = queueCandidate(checked());
    expect(canTransitionCandidate("awaiting_review", "approved")).toBe(true);
    expect(canTransitionCandidate(awaiting.status, "published")).toBe(false);

    const approved: Candidate = {
      ...awaiting,
      status: "approved",
      review: {
        decision: "approved",
        reviewerId: "editor-1",
        reviewerName: "Editor One",
        note: "Checked the independent sources.",
        reviewedAt: "2026-11-30T12:00:00.000Z",
      },
    };
    expect(candidatePublicationIssues(approved)).toEqual([]);
    const place = candidateToPlace(approved, "example-mountain");
    expect(place.id).toBe("example-mountain");
    expect(place.type).toBe("mountain");
    expect(place.verification.humanReviewed).toBe(true);
    expect(place.publication.status).toBe("published");
    expect(place.verification.evidenceSourceIds).toEqual(["wikidata", "osm"]);
  });

  it("blocks publication of a sensitive candidate without a suppression note", () => {
    const awaiting = queueCandidate(
      checked({ sensitivityFlags: ["nesting"], sensitivityNote: "" }),
    );
    const approved: Candidate = {
      ...awaiting,
      status: "approved",
      review: {
        decision: "approved",
        reviewerId: "editor-1",
        reviewerName: "Editor One",
        note: "Checked.",
        reviewedAt: "2026-11-30T12:00:00.000Z",
      },
    };
    expect(candidatePublicationIssues(approved)).toContain(
      "A sensitive candidate needs a suppression note.",
    );
  });
});

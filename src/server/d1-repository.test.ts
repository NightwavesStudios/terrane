import { Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RecordData } from "../types/account";
import {
  buildCandidate,
  candidateToPlace,
  normalizeCandidate,
  queueCandidate,
  runCandidateChecks,
} from "../lib/candidatePipeline";
import type { Candidate, CandidateInput } from "../types/candidate";
import type { Profile } from "../types/record";
import { D1Repository } from "./d1-repository";
import type { D1Database } from "./d1";
import { RevisionConflict } from "./repository";

const profile: Profile = {
  id: "d1-user-a",
  displayName: "Avery Stone",
  email: "avery@example.com",
  units: "imperial",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function record(): RecordData {
  return {
    userLists: [
      {
        id: "wishlist",
        title: "White Mountains",
        objectiveSlugs: ["mount-washington"],
        createdAt: "2024-07-01T10:00:00.000Z",
        updatedAt: "2024-07-01T10:00:00.000Z",
      },
    ],
    trips: [
      {
        id: "trip-1",
        title: "Washington",
        date: "2024-07-01",
        precision: "day",
        source: "manual",
        notes: "",
        peaks: [{ slug: "mount-washington", outcome: "summit" }],
        createdAt: "2024-07-01T10:00:00.000Z",
        updatedAt: "2024-07-01T10:00:00.000Z",
      },
    ],
  };
}

describe("D1Repository", () => {
  let mf: Miniflare;
  let repo: D1Repository;

  beforeAll(async () => {
    mf = new Miniflare({
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      d1Databases: ["DB"],
      compatibilityDate: "2026-11-27",
    });
    const db = (await mf.getD1Database("DB")) as unknown as D1Database;
    repo = new D1Repository(db);
  });

  afterAll(async () => {
    await mf.dispose();
  });

  it("creates a profile and persists a revisioned record in D1", async () => {
    expect(await repo.getProfile(profile.id)).toBeNull();
    const created = await repo.createProfile(profile);
    expect(created.displayName).toBe("Avery Stone");

    const empty = await repo.getRecord(created);
    expect(empty.profile.displayName).toBe("Avery Stone");
    expect(empty.revision).toBe(0);

    const saved = await repo.saveRecord(created, record(), 0);
    expect(saved.revision).toBe(1);

    const loaded = await repo.getRecord(created);
    expect(loaded.revision).toBe(1);
    expect(loaded.record.trips[0].title).toBe("Washington");
    expect(loaded.record.userLists?.[0].title).toBe("White Mountains");
    expect(loaded.record.userLists?.[0].objectiveSlugs).toEqual([
      "mount-washington",
    ]);
  });

  it("refuses a stale write and keeps the stored copy", async () => {
    const created = (await repo.getProfile(profile.id))!;
    await expect(
      repo.saveRecord(created, { ...record(), trips: [] }, 0),
    ).rejects.toBeInstanceOf(RevisionConflict);

    const loaded = await repo.getRecord(created);
    expect(loaded.record.trips).toHaveLength(1);
  });

  it("stores, reviews and publishes a contribution in D1", async () => {
    const created = (await repo.getProfile(profile.id))!;
    const contribution = await repo.createContribution(created, {
      kind: "place",
      slug: "d1-review-crag",
      name: "D1 Review Crag",
      region: "Test Range",
      lat: 44.1,
      lon: -107.2,
      sourceUrl: "https://example.com/d1-review-crag",
      notes: "A sourced test crag for the D1 contribution path.",
      license: "CC0-1.0",
    });
    expect(contribution.status).toBe("pending");

    const pending = await repo.listPendingContributions();
    expect(pending.map((item) => item.id)).toContain(contribution.id);

    const approved = await repo.reviewContribution(
      contribution.id,
      created,
      "approved",
      "Reviewed in the test.",
    );
    expect(approved).toMatchObject({
      status: "approved",
      reviewNote: "Reviewed in the test.",
    });

    const place = await repo.getApprovedPlace("d1-review-crag");
    expect(place).toMatchObject({
      slug: "d1-review-crag",
      name: "D1 Review Crag",
      region: "Test Range",
    });
    expect((await repo.listApprovedPlaces()).map((item) => item.slug)).toContain(
      "d1-review-crag",
    );

    const promoted = await repo.promoteApprovedPlace(
      "d1-review-crag",
      created,
      "https://example.gov/d1-review-crag",
    );
    expect(promoted).toMatchObject({
      coverage: "verified",
      promotionSourceUrl: "https://example.gov/d1-review-crag",
    });
    expect(promoted?.verifiedAt).toBeDefined();
  });

  it("stages, reviews and publishes a candidate in D1", async () => {
    const input: CandidateInput = {
      name: "D1 Test Mountain",
      discipline: "mountaineering",
      subtype: "mountain",
      geometry: { type: "Point", coordinates: [7.5, 46.5] },
      country: "Switzerland",
      sources: [
        {
          id: "wikidata",
          publisher: "Wikidata",
          url: "https://www.wikidata.org/wiki/Q123",
          license: "CC0-1.0",
          recordId: "Q123",
          checkedAt: "2026-11-30",
          independenceKey: "wikidata:Q123",
        },
      ],
      licensingStatus: "clear",
      identityConfidence: "high",
      locationConfidence: "high",
      destinationRelevance: "medium",
    };
    const checked = runCandidateChecks(
      normalizeCandidate(
        buildCandidate(input, "d1-candidate", new Date("2026-11-30T00:00:00Z")),
      ),
      [],
    );
    const queued = queueCandidate(checked);
    await repo.createCandidate(queued);
    expect((await repo.listCandidates("awaiting_review")).map((item) => item.id)).toContain(
      "d1-candidate",
    );

    const approved: Candidate = {
      ...queued,
      status: "approved",
      review: {
        decision: "approved",
        reviewerId: profile.id,
        reviewerName: profile.displayName,
        note: "D1 review.",
        reviewedAt: "2026-11-30T12:00:00.000Z",
      },
    };
    await repo.saveCandidate(approved);
    expect((await repo.getCandidate("d1-candidate"))?.status).toBe("approved");

    const published: Candidate = {
      ...approved,
      status: "published",
      publication: {
        publishedId: "d1-test-mountain",
        publishedAt: "2026-11-30T12:05:00.000Z",
        publishedBy: profile.id,
      },
    };
    await repo.publishCandidate(
      published,
      candidateToPlace(published),
      profile,
    );
    const loaded = await repo.getCandidate("d1-candidate");
    expect(loaded?.status).toBe("published");
    expect(loaded?.publication?.publishedId).toBe("d1-test-mountain");
  });

  it("updates the profile and deletes both tables for the account", async () => {
    const updated = await repo.updateProfile(profile.id, {
      displayName: "Avery Updated",
      units: "metric",
    });
    expect(updated).toMatchObject({ displayName: "Avery Updated", units: "metric" });

    await repo.deleteAccount(profile.id);
    expect(await repo.getProfile(profile.id)).toBeNull();
  });
});

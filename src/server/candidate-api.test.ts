import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { MemoryRepository } from "./memory-repository";
import type { Profile } from "../types/record";

const ORIGIN = "https://terrane.test";

const moderator: Profile = {
  id: "moderator-1",
  displayName: "Editor One",
  email: "editor@example.com",
  units: "metric",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const climber: Profile = {
  id: "climber-1",
  displayName: "Climber One",
  email: "climber@example.com",
  units: "imperial",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const candidateBody = {
  name: "Test Candidate Peak",
  discipline: "mountaineering",
  subtype: "mountain",
  geometry: { type: "Point", coordinates: [8.5, 46.5] },
  country: "Switzerland",
  countryCode: "CH",
  regionPath: ["Valais"],
  sources: [
    {
      id: "wikidata",
      publisher: "Wikidata",
      url: "https://www.wikidata.org/wiki/Q999999",
      license: "CC0-1.0",
      recordId: "Q999999",
      checkedAt: "2026-11-30",
      independenceKey: "wikidata:Q999999",
    },
  ],
  licensingStatus: "clear",
  identityConfidence: "high",
  locationConfidence: "high",
  destinationRelevance: "medium",
};

describe("candidate API", () => {
  let app: ReturnType<typeof createApp>;
  let repository: MemoryRepository;

  beforeAll(() => {
    repository = new MemoryRepository();
    app = createApp({
      repo: repository,
      appOrigin: ORIGIN,
      moderatorEmails: "editor@example.com",
      getUser: async (request) => {
        const id = request.headers.get("x-test-user");
        if (!id) return null;
        return id === moderator.id ? moderator : { ...climber, id };
      },
    });
  });

  function call(path: string, init: RequestInit = {}, userId: string | null = moderator.id) {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (userId) headers.set("x-test-user", userId);
    if (init.method && init.method !== "GET") headers.set("Origin", ORIGIN);
    return app.request(`${ORIGIN}${path}`, { ...init, headers });
  }

  it("keeps candidate staging moderator-only", async () => {
    const response = await call(
      "/api/candidates",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(candidateBody),
      },
      climber.id,
    );
    expect(response.status).toBe(403);
  });

  it("stages a candidate without publishing it", async () => {
    const response = await call("/api/candidates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(candidateBody),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      candidate: {
        id: string;
        status: string;
        proposedId: string;
        review?: unknown;
        publication?: unknown;
      };
    };
    expect(body.candidate.status).toBe("awaiting_review");
    expect(body.candidate.proposedId).toBe("test-candidate-peak");
    expect(body.candidate.review).toBeUndefined();
    expect(body.candidate.publication).toBeUndefined();

    const community = await call("/api/community/places", {}, null);
    const places = (await community.json()) as { places: { slug: string }[] };
    expect(places.places.map((place) => place.slug)).not.toContain(
      "test-candidate-peak",
    );
  });

  it("refuses to publish before approval", async () => {
    const queue = await call("/api/candidates/moderation?status=awaiting_review");
    const body = (await queue.json()) as { candidates: { id: string }[] };
    const candidate = body.candidates.find(
      (entry) => entry.id !== undefined,
    );
    expect(candidate).toBeDefined();
    const publish = await call(`/api/candidates/${candidate!.id}/publish`, {
      method: "POST",
    });
    expect(publish.status).toBe(409);
  });

  it("reviews, approves and then publishes through two separate actions", async () => {
    const queue = await call("/api/candidates/moderation?status=awaiting_review");
    const body = (await queue.json()) as { candidates: { id: string }[] };
    const id = body.candidates[0].id;

    const rejectedWithoutReason = await call(`/api/candidates/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "rejected" }),
    });
    expect(rejectedWithoutReason.status).toBe(400);

    const approved = await call(`/api/candidates/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "approved",
        note: "Checked the source and the coordinates.",
      }),
    });
    expect(approved.status).toBe(200);
    const approvedBody = (await approved.json()) as {
      candidate: { status: string; publication?: unknown };
    };
    expect(approvedBody.candidate.status).toBe("approved");
    expect(approvedBody.candidate.publication).toBeUndefined();

    const published = await call(`/api/candidates/${id}/publish`, {
      method: "POST",
    });
    expect(published.status).toBe(200);
    const publishedBody = (await published.json()) as {
      candidate: { status: string; publication: { publishedId: string } };
      place: { id: string; name: string; type: string };
    };
    expect(publishedBody.candidate.status).toBe("published");
    expect(publishedBody.place).toEqual({
      id: "test-candidate-peak",
      name: "Test Candidate Peak",
      type: "mountain",
    });
    expect(publishedBody.candidate.publication.publishedId).toBe(
      "test-candidate-peak",
    );

    const publishedQueue = await call(
      "/api/candidates/moderation?status=published",
    );
    const publishedList = (await publishedQueue.json()) as {
      candidates: { id: string }[];
    };
    expect(publishedList.candidates.map((entry) => entry.id)).toContain(id);
  });
});

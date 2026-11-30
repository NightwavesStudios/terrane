import type { RecordData } from "../types/account";
import type { Candidate, CandidateStatus } from "../types/candidate";
import type { PlaceEntity } from "../types/place";
import type {
  ApprovedPlace,
  Contribution,
  ContributionInput,
  ContributionStatus,
} from "../types/contribution";
import type { Profile, RecordState } from "../types/record";
import {
  RevisionConflict,
  emptyRecord,
  type RecordSnapshot,
  type Repository,
} from "./repository";

interface Stored {
  profile: Profile;
  record: RecordState;
  revision: number;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class MemoryRepository implements Repository {
  private readonly users = new Map<string, Stored>();
  private readonly contributions = new Map<string, Contribution>();
  private readonly promotions = new Map<
    string,
    { sourceUrl: string; reviewerId: string; promotedAt: string }
  >();
  private readonly candidates = new Map<string, Candidate>();
  private readonly publishedCandidates = new Map<string, PlaceEntity>();

  async getProfile(userId: string): Promise<Profile | null> {
    const stored = this.users.get(userId);
    return stored ? clone(stored.profile) : null;
  }

  async createProfile(profile: Profile): Promise<Profile> {
    const existing = this.users.get(profile.id);
    if (existing) return clone(existing.profile);
    this.users.set(profile.id, {
      profile: clone(profile),
      record: emptyRecord(profile),
      revision: 0,
    });
    return clone(profile);
  }

  async getRecord(profile: Profile): Promise<RecordSnapshot> {
    const stored = this.users.get(profile.id);
    if (!stored) throw new Error("Profile not found.");
    stored.record.profile = profile;
    return {
      profile: clone(profile),
      record: clone(stored.record),
      revision: stored.revision,
    };
  }

  async saveRecord(
    profile: Profile,
    data: RecordData,
    expectedRevision: number,
  ): Promise<{ revision: number }> {
    const stored = this.users.get(profile.id);
    if (!stored) throw new Error("Profile not found.");
    if (stored.revision !== expectedRevision) {
      throw new RevisionConflict(await this.getRecord(profile));
    }
    stored.revision += 1;
    stored.record = { profile, ...clone(data) };
    return { revision: stored.revision };
  }

  async updateProfile(
    userId: string,
    patch: { displayName?: string; units?: Profile["units"] },
  ): Promise<Profile> {
    const stored = this.users.get(userId);
    if (!stored) throw new Error("Profile not found.");
    if (patch.displayName) stored.profile.displayName = patch.displayName;
    if (patch.units) stored.profile.units = patch.units;
    stored.record.profile = stored.profile;
    return clone(stored.profile);
  }

  async deleteAccount(userId: string): Promise<void> {
    this.users.delete(userId);
    for (const [id, contribution] of this.contributions) {
      if (contribution.authorId === userId) this.contributions.delete(id);
    }
  }

  async createContribution(
    profile: Profile,
    input: ContributionInput,
  ): Promise<Contribution> {
    const contribution: Contribution = {
      ...clone(input),
      id: crypto.randomUUID(),
      authorId: profile.id,
      authorName: profile.displayName,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    this.contributions.set(contribution.id, contribution);
    return clone(contribution);
  }

  async listContributions(userId: string): Promise<Contribution[]> {
    return [...this.contributions.values()]
      .filter((contribution) => contribution.authorId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  async listPendingContributions(): Promise<Contribution[]> {
    return [...this.contributions.values()]
      .filter((contribution) => contribution.status === "pending")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(clone);
  }

  async reviewContribution(
    id: string,
    reviewer: Profile,
    status: Exclude<ContributionStatus, "pending">,
    note?: string,
  ): Promise<Contribution | null> {
    const contribution = this.contributions.get(id);
    if (!contribution || contribution.status !== "pending") return null;
    if (status === "approved" && contribution.kind === "place" && contribution.slug) {
      const duplicate = [...this.contributions.values()].some(
        (candidate) =>
          candidate.id !== id &&
          candidate.status === "approved" &&
          candidate.slug === contribution.slug,
      );
      if (duplicate) return null;
    }
    contribution.status = status;
    contribution.reviewedAt = new Date().toISOString();
    contribution.reviewerId = reviewer.id;
    contribution.reviewNote = note;
    return clone(contribution);
  }

  private approvedPlace(contribution: Contribution): ApprovedPlace {
    const promotion = this.promotions.get(contribution.slug!);
    return {
      slug: contribution.slug!,
      name: contribution.name!,
      region: contribution.region,
      lat: contribution.lat!,
      lon: contribution.lon!,
      sourceUrl: contribution.sourceUrl,
      notes: contribution.notes,
      reviewedAt: contribution.reviewedAt,
      coverage: promotion ? "verified" : "community",
      promotionSourceUrl: promotion?.sourceUrl,
      verifiedAt: promotion?.promotedAt ?? contribution.reviewedAt,
    };
  }

  async listApprovedPlaces(): Promise<ApprovedPlace[]> {
    return [...this.contributions.values()]
      .filter(
        (contribution) =>
          contribution.status === "approved" && contribution.kind === "place",
      )
      .sort((a, b) => a.name!.localeCompare(b.name!))
      .map((contribution) => this.approvedPlace(contribution));
  }

  async getApprovedPlace(slug: string): Promise<ApprovedPlace | null> {
    const contribution = [...this.contributions.values()].find(
      (candidate) =>
        candidate.status === "approved" &&
        candidate.kind === "place" &&
        candidate.slug === slug,
    );
    return contribution ? this.approvedPlace(contribution) : null;
  }

  async promoteApprovedPlace(
    slug: string,
    reviewer: Profile,
    sourceUrl: string,
  ): Promise<ApprovedPlace | null> {
    const contribution = [...this.contributions.values()].find(
      (candidate) =>
        candidate.status === "approved" &&
        candidate.kind === "place" &&
        candidate.slug === slug,
    );
    if (!contribution) return null;
    this.promotions.set(slug, {
      sourceUrl,
      reviewerId: reviewer.id,
      promotedAt: new Date().toISOString(),
    });
    return this.approvedPlace(contribution);
  }

  async createCandidate(candidate: Candidate): Promise<Candidate> {
    if (this.candidates.has(candidate.id)) {
      throw new Error("Candidate already exists.");
    }
    this.candidates.set(candidate.id, clone(candidate));
    return clone(candidate);
  }

  async listCandidates(status?: CandidateStatus): Promise<Candidate[]> {
    return [...this.candidates.values()]
      .filter((candidate) => !status || candidate.status === status)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(clone);
  }

  async getCandidate(id: string): Promise<Candidate | null> {
    const candidate = this.candidates.get(id);
    return candidate ? clone(candidate) : null;
  }

  async saveCandidate(candidate: Candidate): Promise<Candidate> {
    if (!this.candidates.has(candidate.id)) {
      throw new Error("Candidate not found.");
    }
    this.candidates.set(candidate.id, clone(candidate));
    return clone(candidate);
  }

  async publishCandidate(
    candidate: Candidate,
    place: PlaceEntity,
    _reviewer: Profile,
  ): Promise<Candidate> {
    if (!this.candidates.has(candidate.id)) {
      throw new Error("Candidate not found.");
    }
    this.candidates.set(candidate.id, clone(candidate));
    this.publishedCandidates.set(place.id, clone(place));
    return clone(candidate);
  }

  /** Test seam: the published projection is never returned by a public route yet. */
  listPublishedCandidatePlaces(): PlaceEntity[] {
    return [...this.publishedCandidates.values()].map(clone);
  }
}

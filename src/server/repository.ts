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

export interface RecordSnapshot {
  profile: Profile;
  record: RecordState;
  revision: number;
}

export class RevisionConflict extends Error {
  readonly current: RecordSnapshot;

  constructor(current: RecordSnapshot) {
    super("The record changed in another session.");
    this.name = "RevisionConflict";
    this.current = current;
  }
}

export interface Repository {
  getProfile(userId: string): Promise<Profile | null>;
  createProfile(profile: Profile): Promise<Profile>;
  getRecord(profile: Profile): Promise<RecordSnapshot>;
  saveRecord(
    profile: Profile,
    data: RecordData,
    expectedRevision: number,
  ): Promise<{ revision: number }>;
  updateProfile(
    userId: string,
    patch: { displayName?: string; units?: Profile["units"] },
  ): Promise<Profile>;
  deleteAccount(userId: string): Promise<void>;
  createContribution(
    profile: Profile,
    input: ContributionInput,
  ): Promise<Contribution>;
  listContributions(userId: string): Promise<Contribution[]>;
  listPendingContributions(): Promise<Contribution[]>;
  reviewContribution(
    id: string,
    reviewer: Profile,
    status: Exclude<ContributionStatus, "pending">,
    note?: string,
  ): Promise<Contribution | null>;
  listApprovedPlaces(): Promise<ApprovedPlace[]>;
  getApprovedPlace(slug: string): Promise<ApprovedPlace | null>;
  promoteApprovedPlace(
    slug: string,
    reviewer: Profile,
    sourceUrl: string,
  ): Promise<ApprovedPlace | null>;
  createCandidate(candidate: Candidate): Promise<Candidate>;
  listCandidates(status?: CandidateStatus): Promise<Candidate[]>;
  getCandidate(id: string): Promise<Candidate | null>;
  saveCandidate(candidate: Candidate): Promise<Candidate>;
  publishCandidate(
    candidate: Candidate,
    place: PlaceEntity,
    reviewer: Profile,
  ): Promise<Candidate>;
}

export function emptyRecord(profile: Profile): RecordState {
  return {
    profile,
    startedLists: [],
    listStarts: {},
    badges: [],
    listCompletions: [],
    userLists: [],
    trips: [],
  };
}

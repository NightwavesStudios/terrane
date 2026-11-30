import type { RecordData } from "../types/account";
import type { Candidate, CandidateStatus } from "../types/candidate";
import type { PlaceEntity } from "../types/place";
import type {
  ApprovedPlace,
  Contribution,
  ContributionInput,
  ContributionKind,
  ContributionStatus,
} from "../types/contribution";
import type { Profile, RecordState } from "../types/record";
import type { D1Database } from "./d1";
import {
  RevisionConflict,
  emptyRecord,
  type RecordSnapshot,
  type Repository,
} from "./repository";
import { ensureSchema } from "./schema";

interface ProfileRow {
  user_id: string;
  display_name: string;
  email: string;
  units: string;
  created_at: string;
}

interface RecordRow {
  revision: number;
  data: string;
}

interface ContributionRow {
  id: string;
  author_id: string;
  author_name: string;
  kind: string;
  status: string;
  target_slug: string | null;
  slug: string | null;
  name: string | null;
  region: string | null;
  lat: number | null;
  lon: number | null;
  source_url: string;
  notes: string;
  license: string;
  created_at: string;
  reviewed_at: string | null;
  reviewer_id: string | null;
  review_note: string | null;
  promotion_source_url?: string | null;
  promoted_at?: string | null;
}

function asContribution(row: ContributionRow): Contribution {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    kind: row.kind as ContributionKind,
    status: row.status as ContributionStatus,
    targetSlug: row.target_slug ?? undefined,
    slug: row.slug ?? undefined,
    name: row.name ?? undefined,
    region: row.region ?? undefined,
    lat: row.lat === null ? undefined : Number(row.lat),
    lon: row.lon === null ? undefined : Number(row.lon),
    sourceUrl: row.source_url,
    notes: row.notes,
    license: "CC0-1.0",
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewerId: row.reviewer_id ?? undefined,
    reviewNote: row.review_note ?? undefined,
  };
}

interface CandidateRow {
  payload: string;
}

function asCandidate(row: CandidateRow): Candidate {
  return JSON.parse(row.payload) as Candidate;
}

const CANDIDATE_COLUMNS =
  "id, status, discipline, subtype, name, country, proposed_id, score, payload, created_at, updated_at, reviewer_id, reviewed_at, decision_note, published_at";

function asApprovedPlace(row: ContributionRow): ApprovedPlace {
  return {
    slug: row.slug!,
    name: row.name!,
    region: row.region ?? undefined,
    lat: Number(row.lat),
    lon: Number(row.lon),
    sourceUrl: row.source_url,
    notes: row.notes,
    reviewedAt: row.reviewed_at ?? undefined,
    coverage: row.promoted_at ? "verified" : "community",
    promotionSourceUrl: row.promotion_source_url ?? undefined,
    verifiedAt: row.promoted_at ?? row.reviewed_at ?? undefined,
  };
}

const CONTRIBUTION_COLUMNS =
  "id, author_id, author_name, kind, status, target_slug, slug, name, region, lat, lon, source_url, notes, license, created_at, reviewed_at, reviewer_id, review_note";
const APPROVED_PLACE_COLUMNS = `${CONTRIBUTION_COLUMNS.split(",")
  .map((column) => `c.${column.trim()}`)
  .join(", ")}, p.source_url AS promotion_source_url, p.promoted_at`;

function units(value: string): Profile["units"] {
  return value === "metric" ? "metric" : "imperial";
}

function asProfile(row: ProfileRow): Profile {
  return {
    id: row.user_id,
    displayName: row.display_name,
    email: row.email,
    units: units(row.units),
    createdAt: row.created_at,
  };
}

export class D1Repository implements Repository {
  constructor(private readonly db: D1Database) {}

  async getProfile(userId: string): Promise<Profile | null> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare("SELECT user_id, display_name, email, units, created_at FROM profiles WHERE user_id = ?")
      .bind(userId)
      .first<ProfileRow>();
    return row ? asProfile(row) : null;
  }

  async createProfile(profile: Profile): Promise<Profile> {
    await ensureSchema(this.db);
    const now = new Date().toISOString();
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO profiles (user_id, display_name, email, units, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(
        profile.id,
        profile.displayName,
        profile.email,
        profile.units,
        profile.createdAt,
        now,
      )
      .run();
    const row = await this.db
      .prepare("SELECT user_id, display_name, email, units, created_at FROM profiles WHERE user_id = ?")
      .bind(profile.id)
      .first<ProfileRow>();
    if (!row) throw new Error("Could not create profile.");
    return asProfile(row);
  }

  async getRecord(profile: Profile): Promise<RecordSnapshot> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare("SELECT revision, data FROM user_records WHERE user_id = ?")
      .bind(profile.id)
      .first<RecordRow>();
    if (!row) {
      return { profile, record: emptyRecord(profile), revision: 0 };
    }
    const parsed = JSON.parse(row.data) as Omit<RecordState, "profile">;
    return {
      profile,
      record: { profile, ...parsed },
      revision: Number(row.revision),
    };
  }

  async saveRecord(
    profile: Profile,
    data: RecordData,
    expectedRevision: number,
  ): Promise<{ revision: number }> {
    await ensureSchema(this.db);
    const existing = await this.db
      .prepare("SELECT revision FROM user_records WHERE user_id = ?")
      .bind(profile.id)
      .first<{ revision: number }>();

    if (!existing) {
      if (expectedRevision !== 0) {
        throw new RevisionConflict(await this.getRecord(profile));
      }
      const inserted = await this.db
        .prepare(
          "INSERT INTO user_records (user_id, revision, data, updated_at) VALUES (?, 1, ?, ?) ON CONFLICT(user_id) DO NOTHING RETURNING revision",
        )
        .bind(profile.id, JSON.stringify(data), new Date().toISOString())
        .first<{ revision: number }>();
      if (inserted) return { revision: Number(inserted.revision) };
      throw new RevisionConflict(await this.getRecord(profile));
    }

    if (Number(existing.revision) !== expectedRevision) {
      throw new RevisionConflict(await this.getRecord(profile));
    }

    const updated = await this.db
      .prepare(
        "UPDATE user_records SET revision = revision + 1, data = ?, updated_at = ? WHERE user_id = ? AND revision = ? RETURNING revision",
      )
      .bind(JSON.stringify(data), new Date().toISOString(), profile.id, expectedRevision)
      .first<{ revision: number }>();

    if (!updated) throw new RevisionConflict(await this.getRecord(profile));
    return { revision: Number(updated.revision) };
  }

  async updateProfile(
    userId: string,
    patch: { displayName?: string; units?: Profile["units"] },
  ): Promise<Profile> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare("SELECT user_id, display_name, email, units, created_at FROM profiles WHERE user_id = ?")
      .bind(userId)
      .first<ProfileRow>();
    if (!row) throw new Error("Profile not found.");
    const displayName = patch.displayName ?? row.display_name;
    const nextUnits = patch.units ?? units(row.units);
    await this.db
      .prepare("UPDATE profiles SET display_name = ?, units = ?, updated_at = ? WHERE user_id = ?")
      .bind(displayName, nextUnits, new Date().toISOString(), userId)
      .run();
    return asProfile({
      ...row,
      display_name: displayName,
      units: nextUnits,
    });
  }

  async deleteAccount(userId: string): Promise<void> {
    await ensureSchema(this.db);
    await this.db.batch([
      this.db.prepare("DELETE FROM user_records WHERE user_id = ?").bind(userId),
      this.db.prepare("DELETE FROM contributions WHERE author_id = ?").bind(userId),
      this.db.prepare("DELETE FROM profiles WHERE user_id = ?").bind(userId),
    ]);
  }

  async createContribution(
    profile: Profile,
    input: ContributionInput,
  ): Promise<Contribution> {
    await ensureSchema(this.db);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    await this.db
      .prepare(
        "INSERT INTO contributions (id, author_id, author_name, kind, status, target_slug, slug, name, region, lat, lon, source_url, notes, license, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        id,
        profile.id,
        profile.displayName,
        input.kind,
        input.targetSlug ?? null,
        input.slug ?? null,
        input.name ?? null,
        input.region ?? null,
        input.lat ?? null,
        input.lon ?? null,
        input.sourceUrl,
        input.notes,
        input.license,
        createdAt,
      )
      .run();
    const row = await this.db
      .prepare(`SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE id = ?`)
      .bind(id)
      .first<ContributionRow>();
    if (!row) throw new Error("Could not create contribution.");
    return asContribution(row);
  }

  async listContributions(userId: string): Promise<Contribution[]> {
    await ensureSchema(this.db);
    const result = await this.db
      .prepare(
        `SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE author_id = ? ORDER BY created_at DESC`,
      )
      .bind(userId)
      .all<ContributionRow>();
    return (result.results ?? []).map(asContribution);
  }

  async listPendingContributions(): Promise<Contribution[]> {
    await ensureSchema(this.db);
    const result = await this.db
      .prepare(
        `SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE status = 'pending' ORDER BY created_at ASC`,
      )
      .all<ContributionRow>();
    return (result.results ?? []).map(asContribution);
  }

  async reviewContribution(
    id: string,
    reviewer: Profile,
    status: Exclude<ContributionStatus, "pending">,
    note?: string,
  ): Promise<Contribution | null> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare(
        `UPDATE contributions SET status = ?, reviewed_at = ?, reviewer_id = ?, review_note = ? WHERE id = ? AND status = 'pending' RETURNING ${CONTRIBUTION_COLUMNS}`,
      )
      .bind(status, new Date().toISOString(), reviewer.id, note ?? null, id)
      .first<ContributionRow>();
    return row ? asContribution(row) : null;
  }

  async listApprovedPlaces(): Promise<ApprovedPlace[]> {
    await ensureSchema(this.db);
    const result = await this.db
      .prepare(
        `SELECT ${APPROVED_PLACE_COLUMNS} FROM contributions c LEFT JOIN place_promotions p ON p.slug = c.slug WHERE c.status = 'approved' AND c.kind = 'place' ORDER BY c.name ASC`,
      )
      .all<ContributionRow>();
    return (result.results ?? []).map(asApprovedPlace);
  }

  async getApprovedPlace(slug: string): Promise<ApprovedPlace | null> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare(
        `SELECT ${APPROVED_PLACE_COLUMNS} FROM contributions c LEFT JOIN place_promotions p ON p.slug = c.slug WHERE c.status = 'approved' AND c.kind = 'place' AND c.slug = ?`,
      )
      .bind(slug)
      .first<ContributionRow>();
    return row ? asApprovedPlace(row) : null;
  }

  async promoteApprovedPlace(
    slug: string,
    reviewer: Profile,
    sourceUrl: string,
  ): Promise<ApprovedPlace | null> {
    await ensureSchema(this.db);
    const existing = await this.getApprovedPlace(slug);
    if (!existing) return null;
    await this.db
      .prepare(
        "INSERT INTO place_promotions (slug, source_url, reviewer_id, promoted_at) VALUES (?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET source_url = excluded.source_url, reviewer_id = excluded.reviewer_id, promoted_at = excluded.promoted_at",
      )
      .bind(slug, sourceUrl, reviewer.id, new Date().toISOString())
      .run();
    return this.getApprovedPlace(slug);
  }

  async createCandidate(candidate: Candidate): Promise<Candidate> {
    await ensureSchema(this.db);
    await this.db
      .prepare(
        "INSERT INTO place_candidates (id, status, discipline, subtype, name, country, proposed_id, score, payload, created_at, updated_at, reviewer_id, reviewed_at, decision_note, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        candidate.id,
        candidate.status,
        candidate.discipline,
        candidate.subtype,
        candidate.name,
        candidate.country,
        candidate.proposedId,
        candidate.score,
        JSON.stringify(candidate),
        candidate.createdAt,
        candidate.updatedAt,
        candidate.review?.reviewerId ?? null,
        candidate.review?.reviewedAt ?? null,
        candidate.review?.note ?? null,
        candidate.publication?.publishedAt ?? null,
      )
      .run();
    return candidate;
  }

  async listCandidates(status?: CandidateStatus): Promise<Candidate[]> {
    await ensureSchema(this.db);
    const result = status
      ? await this.db
          .prepare(
            `SELECT ${CANDIDATE_COLUMNS} FROM place_candidates WHERE status = ? ORDER BY updated_at DESC`,
          )
          .bind(status)
          .all<CandidateRow>()
      : await this.db
          .prepare(
            `SELECT ${CANDIDATE_COLUMNS} FROM place_candidates ORDER BY updated_at DESC`,
          )
          .all<CandidateRow>();
    return (result.results ?? []).map(asCandidate);
  }

  async getCandidate(id: string): Promise<Candidate | null> {
    await ensureSchema(this.db);
    const row = await this.db
      .prepare(`SELECT ${CANDIDATE_COLUMNS} FROM place_candidates WHERE id = ?`)
      .bind(id)
      .first<CandidateRow>();
    return row ? asCandidate(row) : null;
  }

  async saveCandidate(candidate: Candidate): Promise<Candidate> {
    await ensureSchema(this.db);
    await this.db
      .prepare(
        "UPDATE place_candidates SET status = ?, discipline = ?, subtype = ?, name = ?, country = ?, proposed_id = ?, score = ?, payload = ?, updated_at = ?, reviewer_id = ?, reviewed_at = ?, decision_note = ?, published_at = ? WHERE id = ?",
      )
      .bind(
        candidate.status,
        candidate.discipline,
        candidate.subtype,
        candidate.name,
        candidate.country,
        candidate.proposedId,
        candidate.score,
        JSON.stringify(candidate),
        candidate.updatedAt,
        candidate.review?.reviewerId ?? null,
        candidate.review?.reviewedAt ?? null,
        candidate.review?.note ?? null,
        candidate.publication?.publishedAt ?? null,
        candidate.id,
      )
      .run();
    return candidate;
  }

  async publishCandidate(
    candidate: Candidate,
    place: PlaceEntity,
    reviewer: Profile,
  ): Promise<Candidate> {
    await ensureSchema(this.db);
    await this.db.batch([
      this.db
        .prepare(
          "UPDATE place_candidates SET status = ?, payload = ?, updated_at = ?, reviewer_id = ?, reviewed_at = ?, decision_note = ?, published_at = ? WHERE id = ?",
        )
        .bind(
          candidate.status,
          JSON.stringify(candidate),
          candidate.updatedAt,
          candidate.review?.reviewerId ?? reviewer.id,
          candidate.review?.reviewedAt ?? null,
          candidate.review?.note ?? null,
          candidate.publication?.publishedAt ?? null,
          candidate.id,
        ),
      this.db
        .prepare(
          "INSERT OR IGNORE INTO published_places (id, candidate_id, payload, published_at, published_by) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(
          place.id,
          candidate.id,
          JSON.stringify(place),
          candidate.publication?.publishedAt ?? new Date().toISOString(),
          reviewer.id,
        ),
    ]);
    return candidate;
  }
}

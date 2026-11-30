import {
  startAuthentication,
  startRegistration,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import type { RecordData, AccountSession } from "../types/account";
import type { Candidate, CandidateStatus } from "../types/candidate";
import type { Place } from "../types/catalogue";
import type {
  ApprovedPlace,
  Contribution,
  ContributionInput,
} from "../types/contribution";
import type { Profile } from "../types/record";

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Request failed with ${response.status}.`;
    throw new ApiError(detail, response.status, payload);
  }

  return payload as T;
}

export async function fetchAccount(): Promise<AccountSession | undefined> {
  return request<AccountSession>("/api/session");
}

export async function saveRecord(record: RecordData, revision: number): Promise<{ revision: number }> {
  return request<{ revision: number }>("/api/record", {
    method: "PUT",
    body: JSON.stringify({ record, revision }),
  });
}

export async function updateAccountProfile(patch: {
  displayName?: string;
  units?: Profile["units"];
}): Promise<{ profile: Profile }> {
  return request<{ profile: Profile }>("/api/me", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteAccount(): Promise<void> {
  await request<void>("/api/me", { method: "DELETE" });
}

export async function signOutNow(): Promise<void> {
  await request<void>("/api/auth/logout", { method: "POST" });
}

export interface CreatedAccount {
  profile: Profile;
  recoveryCode: string;
}

export async function registerAccount(name: string, email: string): Promise<CreatedAccount> {
  const start = await request<{ options: PublicKeyCredentialCreationOptionsJSON }>(
    "/api/auth/register/options",
    {
      method: "POST",
      body: JSON.stringify({ name, email }),
    },
  );
  const response: RegistrationResponseJSON = await startRegistration({
    optionsJSON: start.options,
  });
  return request<CreatedAccount>("/api/auth/register/verify", {
    method: "POST",
    body: JSON.stringify({ response }),
  });
}

export async function signInWithPasskey(): Promise<Profile> {
  const start = await request<{ options: PublicKeyCredentialRequestOptionsJSON }>(
    "/api/auth/login/options",
    { method: "POST" },
  );
  const response: AuthenticationResponseJSON = await startAuthentication({
    optionsJSON: start.options,
  });
  const result = await request<{ profile: Profile }>("/api/auth/login/verify", {
    method: "POST",
    body: JSON.stringify({ response }),
  });
  return result.profile;
}

export async function signInWithRecovery(code: string): Promise<Profile> {
  const result = await request<{ profile: Profile }>("/api/auth/recovery", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  return result.profile;
}

export async function addPasskey(): Promise<void> {
  const start = await request<{ options: PublicKeyCredentialCreationOptionsJSON }>(
    "/api/auth/passkey/options",
    { method: "POST" },
  );
  const response: RegistrationResponseJSON = await startRegistration({
    optionsJSON: start.options,
  });
  await request<{ ok: true }>("/api/auth/passkey/verify", {
    method: "POST",
    body: JSON.stringify({ response }),
  });
}

function approvedPlace(place: ApprovedPlace): Place {
  return {
    slug: place.slug,
    name: place.name,
    kind: "crag",
    region: place.region,
    lat: place.lat,
    lon: place.lon,
    disciplines: [],
    coverage: place.coverage,
    summary: place.notes,
    sources: [
      {
        sourceUrl: place.sourceUrl,
        label: "Contributor source",
        kind: "community",
        license: "CC0-1.0",
        verifiedAt: place.reviewedAt?.slice(0, 10),
      },
      ...(place.promotionSourceUrl
        ? [
            {
              sourceUrl: place.promotionSourceUrl,
              label: "Official promotion source",
              kind: "official" as const,
              verifiedAt: place.verifiedAt?.slice(0, 10),
            },
          ]
        : []),
    ],
  };
}

export async function fetchApprovedPlaceRecords(): Promise<ApprovedPlace[]> {
  const result = await request<{ places: ApprovedPlace[] }>("/api/community/places");
  return result.places;
}

export async function promoteApprovedPlace(
  slug: string,
  sourceUrl: string,
): Promise<ApprovedPlace> {
  const result = await request<{ place: ApprovedPlace }>(
    `/api/community/places/${encodeURIComponent(slug)}/promote`,
    { method: "POST", body: JSON.stringify({ sourceUrl }) },
  );
  return result.place;
}

export async function fetchApprovedPlaces(): Promise<Place[]> {
  const result = await request<{ places: ApprovedPlace[] }>("/api/community/places");
  return result.places.map(approvedPlace);
}

export async function fetchApprovedPlace(slug: string): Promise<Place | null> {
  try {
    const result = await request<{ place: ApprovedPlace }>(
      `/api/community/places/${encodeURIComponent(slug)}`,
    );
    return approvedPlace(result.place);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function submitContribution(
  input: ContributionInput,
): Promise<Contribution> {
  const result = await request<{ contribution: Contribution }>("/api/contributions", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.contribution;
}

export async function fetchMyContributions(): Promise<Contribution[]> {
  const result = await request<{ contributions: Contribution[] }>(
    "/api/contributions/mine",
  );
  return result.contributions;
}

export async function fetchModerationQueue(): Promise<Contribution[]> {
  const result = await request<{ contributions: Contribution[] }>(
    "/api/contributions/moderation",
  );
  return result.contributions;
}

export async function reviewContribution(
  id: string,
  status: "approved" | "rejected",
  note?: string,
): Promise<Contribution> {
  const result = await request<{ contribution: Contribution }>(
    `/api/contributions/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      body: JSON.stringify({ status, note }),
    },
  );
  return result.contribution;
}

export async function fetchCandidateQueue(
  status?: CandidateStatus,
): Promise<Candidate[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const result = await request<{ candidates: Candidate[] }>(
    `/api/candidates/moderation${query}`,
  );
  return result.candidates;
}

export async function reviewStagedCandidate(
  id: string,
  status: "approved" | "rejected" | "needs_reverification",
  note?: string,
): Promise<Candidate> {
  const result = await request<{ candidate: Candidate }>(
    `/api/candidates/${encodeURIComponent(id)}/review`,
    { method: "POST", body: JSON.stringify({ status, note }) },
  );
  return result.candidate;
}

export async function publishStagedCandidate(
  id: string,
): Promise<{ candidate: Candidate; place: { id: string; name: string } }> {
  return request<{ candidate: Candidate; place: { id: string; name: string } }>(
    `/api/candidates/${encodeURIComponent(id)}/publish`,
    { method: "POST" },
  );
}

export async function rotateRecoveryKey(): Promise<string> {
  const result = await request<{ recoveryCode: string }>("/api/auth/recovery/rotate", {
    method: "POST",
  });
  return result.recoveryCode;
}

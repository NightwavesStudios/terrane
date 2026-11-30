import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { RecordData } from "../types/account";
import { PEAKS, PLACES } from "../data/catalogue";
import { slugify } from "../lib/slugify";
import {
  buildCandidate,
  canTransitionCandidate,
  candidatePublicationIssues,
  candidateToPlace,
  normalizeCandidate,
  queueCandidate,
  runCandidateChecks,
} from "../lib/candidatePipeline";
import {
  CANDIDATE_CONFIDENCE,
  CANDIDATE_STATUSES,
  DESTINATION_RELEVANCE,
  DUPLICATE_STATUSES,
  LICENSING_STATUSES,
  type CandidateInput,
  type CandidateStatus,
  type KnownIdentity,
} from "../types/candidate";
import type { ApprovedPlace } from "../types/contribution";
import type { Profile } from "../types/record";
import {
  AuthError,
  FLOW_COOKIE,
  SESSION_COOKIE,
  SESSION_DAYS,
  type PasskeyAuth,
} from "./passkey-auth";
import { parseRecordData } from "./record-schema";
import { RevisionConflict, type Repository } from "./repository";

interface AppVariables {
  user: Profile;
}

type AppContext = Context<{ Variables: AppVariables }>;

export interface AppOptions {
  repo: Repository;
  appOrigin: string;
  auth?: PasskeyAuth | null;
  /** Comma-separated account emails allowed to review contributions. */
  moderatorEmails?: string;
  /** Test seam for route-level moderator checks. */
  isModerator?: (profile: Profile) => boolean;
  /** Test seam for route-level account isolation tests. */
  getUser?: (request: Request) => Promise<Profile | null>;
}

function problem(status: number, title: string, detail: string, extra: object = {}) {
  return Response.json(
    {
      type: "about:blank",
      title,
      status,
      detail,
      ...extra,
    },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "private, no-store",
      },
    },
  );
}

function sameOrigin(request: Request, origin: string): boolean {
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin) return requestOrigin === origin;
  return request.headers.get("sec-fetch-site") === "same-origin";
}

const profilePatch = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    units: z.enum(["imperial", "metric"]).optional(),
  })
  .refine((value) => value.displayName !== undefined || value.units !== undefined, {
    message: "Provide a name or units.",
  });

const recordPut = z.object({
  revision: z.number().int().min(0).max(1_000_000),
  record: z.unknown(),
});

const credentials = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().max(254).optional(),
});

const registrationResponse = z.object({
  response: z.unknown(),
});

const recoveryBody = z.object({
  code: z.string().min(1).max(200),
});

const httpsUrl = z.string().trim().max(500).refine((value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "Enter an https source URL.");

const contributionBody = z
  .object({
    kind: z.enum(["place", "correction", "access"]),
    targetSlug: z.string().trim().min(1).max(160).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    region: z.string().trim().max(160).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(),
    sourceUrl: httpsUrl,
    notes: z.string().trim().min(10).max(2_000),
    license: z.literal("CC0-1.0"),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "place") {
      if (!value.name) {
        ctx.addIssue({ code: "custom", path: ["name"], message: "Name the place." });
      }
      if (value.lat === undefined || value.lon === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["lat"],
          message: "Add the place coordinates.",
        });
      }
    } else if (!value.targetSlug) {
      ctx.addIssue({
        code: "custom",
        path: ["targetSlug"],
        message: "Choose the place this note is about.",
      });
    }
  });

const reviewBody = z.object({
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1_000).optional(),
});

const promotionBody = z.object({ sourceUrl: httpsUrl });

const candidatePosition = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const candidateGeometry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Point"), coordinates: candidatePosition }),
  z.object({
    type: z.literal("LineString"),
    coordinates: z.array(candidatePosition).min(2).max(50_000),
  }),
  z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(z.array(candidatePosition).min(4)).min(1),
  }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z
      .array(z.array(z.array(candidatePosition).min(4)).min(1))
      .min(1),
  }),
]);

const candidateSource = z.object({
  id: z.string().trim().min(1).max(120),
  publisher: z.string().trim().min(1).max(160),
  url: httpsUrl,
  license: z.string().trim().min(1).max(120),
  recordId: z.string().trim().max(200).optional(),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  independenceKey: z.string().trim().min(1).max(300),
  fields: z.array(z.string().trim().max(80)).max(40).optional(),
});

const candidateBody = z.object({
  proposedId: z.string().trim().max(200).optional(),
  name: z.string().trim().min(1).max(160),
  aliases: z.array(z.string().trim().max(160)).max(20).optional(),
  discipline: z.enum([
    "climbing",
    "mountaineering",
    "hiking",
    "camping",
    "caving",
    "water",
    "natural_landmark",
  ]),
  subtype: z.string().trim().min(1).max(80),
  geometry: candidateGeometry,
  country: z.string().trim().max(120).optional(),
  countryCode: z.string().trim().max(3).optional(),
  regionPath: z.array(z.string().trim().max(120)).max(12).optional(),
  parentId: z.string().trim().max(200).optional(),
  sources: z.array(candidateSource).min(1).max(20),
  discoverySourceId: z.string().trim().max(120).optional(),
  identityConfidence: z.enum(CANDIDATE_CONFIDENCE).optional(),
  locationConfidence: z.enum(CANDIDATE_CONFIDENCE).optional(),
  destinationRelevance: z.enum(DESTINATION_RELEVANCE).optional(),
  duplicateStatus: z.enum(DUPLICATE_STATUSES).optional(),
  sensitivityFlags: z.array(z.string().trim().max(80)).max(20).optional(),
  sensitivityNote: z.string().trim().max(500).optional(),
  suppressExactLocation: z.boolean().optional(),
  accessSummary: z.string().trim().max(500).optional(),
  licensingStatus: z.enum(LICENSING_STATUSES).optional(),
});

const candidateReviewBody = z
  .object({
    status: z.enum(["approved", "rejected", "needs_reverification"]),
    note: z.string().trim().max(1_000).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.status !== "approved" &&
      (!value.note || value.note.trim().length < 3)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "A rejection or re-verification needs a short reason.",
      });
    }
  });

const EXISTING_PLACE_SLUGS = new Set(PLACES.map((place) => place.slug));

function knownIdentities(approved: ApprovedPlace[]): KnownIdentity[] {
  return [
    ...PEAKS.map((peak) => ({
      id: peak.slug,
      name: peak.name,
      lat: peak.lat,
      lon: peak.lon,
    })),
    ...PLACES.map((place) => ({
      id: place.slug,
      name: place.name,
      country: place.country,
      lat: place.lat,
      lon: place.lon,
    })),
    ...approved.map((place) => ({
      id: place.slug,
      name: place.name,
      lat: place.lat,
      lon: place.lon,
    })),
  ];
}

export function createApp({
  repo,
  appOrigin,
  auth = null,
  moderatorEmails = "",
  isModerator: moderatorCheck,
  getUser,
}: AppOptions) {
  const app = new Hono<{ Variables: AppVariables }>();
  const origin = appOrigin.replace(/\/$/, "");
  const secure = origin.startsWith("https://");
  const moderators = new Set(
    moderatorEmails
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );

  function isModerator(profile: Profile): boolean {
    if (moderatorCheck) return moderatorCheck(profile);
    return Boolean(profile.email) && moderators.has(profile.email.toLowerCase());
  }

  async function currentUser(c: AppContext): Promise<Profile | null> {
    if (getUser) return getUser(c.req.raw);
    if (!auth) return null;
    return auth.session(getCookie(c, SESSION_COOKIE));
  }

  async function loadProfile(user: Profile): Promise<Profile> {
    return (await repo.getProfile(user.id)) ?? (await repo.createProfile(user));
  }

  function setSession(c: AppContext, token: string) {
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure,
      sameSite: "Lax",
      path: "/",
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });
  }

  function setFlow(c: AppContext, flowId: string) {
    setCookie(c, FLOW_COOKIE, flowId, {
      httpOnly: true,
      secure,
      sameSite: "Lax",
      path: "/",
      maxAge: 5 * 60,
    });
  }

  function authError(_c: AppContext, error: unknown) {
    if (error instanceof AuthError) return problem(error.status, "Account", error.message);
    throw error;
  }

  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  });

  app.get("/api/health", (c) =>
    c.json({ ok: true, storage: "d1", accounts: "passkey" }),
  );

  app.use("/api/*", async (c, next) => {
    const method = c.req.method.toUpperCase();
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      if (!sameOrigin(c.req.raw, origin)) {
        return problem(403, "Forbidden", "This request did not come from Terrane.");
      }
    }
    await next();
  });

  app.post("/api/auth/register/options", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = credentials.safeParse(body);
    if (!parsed.success) return problem(400, "Invalid account", "Enter your name.");
    try {
      const result = await auth.registerOptions(parsed.data);
      setFlow(c, result.flowId);
      return c.json({ options: result.options });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/register/verify", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = registrationResponse.safeParse(body);
    if (!parsed.success) return problem(400, "Invalid passkey", "The passkey response is missing.");
    try {
      const result = await auth.registerVerify(
        parsed.data.response as Parameters<PasskeyAuth["registerVerify"]>[0],
        getCookie(c, FLOW_COOKIE),
      );
      deleteCookie(c, FLOW_COOKIE, { path: "/" });
      setSession(c, result.token);
      return c.json({ profile: result.profile, recoveryCode: result.recoveryCode });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/login/options", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    try {
      const result = await auth.loginOptions();
      setFlow(c, result.flowId);
      return c.json({ options: result.options });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/login/verify", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = registrationResponse.safeParse(body);
    if (!parsed.success) return problem(400, "Invalid passkey", "The passkey response is missing.");
    try {
      const result = await auth.loginVerify(
        parsed.data.response as Parameters<PasskeyAuth["loginVerify"]>[0],
        getCookie(c, FLOW_COOKIE),
      );
      deleteCookie(c, FLOW_COOKIE, { path: "/" });
      setSession(c, result.token);
      return c.json({ profile: result.profile });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/recovery", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = recoveryBody.safeParse(body);
    if (!parsed.success) return problem(400, "Invalid recovery key", "Enter your recovery key.");
    try {
      const result = await auth.recovery(parsed.data.code);
      setSession(c, result.token);
      return c.json({ profile: result.profile });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/logout", async (c) => {
    if (auth) await auth.logout(getCookie(c, SESSION_COOKIE));
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.body(null, 204);
  });

  app.get("/api/session", async (c) => {
    const user = await currentUser(c);
    if (!user) return c.body(null, 204);
    await loadProfile(user);
    const snapshot = await repo.getRecord(user);
    return c.json({ ...snapshot, moderator: isModerator(user) });
  });

  app.use("/api/me", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to open this record.");
    }
    c.set("user", user);
    await next();
  });

  app.use("/api/record", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to open this record.");
    }
    c.set("user", user);
    await next();
  });

  app.get("/api/me", async (c) => {
    const user = await loadProfile(c.get("user"));
    const snapshot = await repo.getRecord(user);
    return c.json({ ...snapshot, moderator: isModerator(user) });
  });

  app.use("/api/contributions", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to contribute.");
    }
    c.set("user", user);
    await next();
  });

  app.use("/api/contributions/*", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to contribute.");
    }
    c.set("user", user);
    await next();
  });

  app.use("/api/candidates", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to review candidates.");
    }
    c.set("user", user);
    await next();
  });

  app.use("/api/candidates/*", async (c, next) => {
    const user = await currentUser(c);
    if (!user) {
      return problem(401, "Sign in required", "Sign in with a passkey to review candidates.");
    }
    c.set("user", user);
    await next();
  });

  app.patch("/api/me", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = profilePatch.safeParse(body);
    if (!parsed.success) {
      return problem(400, "Invalid profile", parsed.error.issues[0]?.message ?? "Check the profile fields.");
    }
    const user = await loadProfile(c.get("user"));
    const profile: Profile = await repo.updateProfile(user.id, parsed.data);
    return c.json({ profile });
  });

  app.put("/api/record", async (c) => {
    const length = Number(c.req.header("content-length") ?? 0);
    if (length > 1_200_000) {
      return problem(413, "Record too large", "This record exceeds the server limit.");
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const envelope = recordPut.safeParse(body);
    if (!envelope.success) {
      return problem(400, "Invalid revision", "The record revision is missing or invalid.");
    }

    let record: RecordData;
    try {
      record = parseRecordData(envelope.data.record);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return problem(
          400,
          "Invalid record",
          error.issues[0]?.message ?? "The record contains an unsupported field.",
        );
      }
      return problem(400, "Invalid record", "The record could not be read.");
    }

    const user = await loadProfile(c.get("user"));
    try {
      const result = await repo.saveRecord(user, record, envelope.data.revision);
      return c.json(result);
    } catch (error) {
      if (error instanceof RevisionConflict) {
        return problem(
          409,
          "Record changed",
          "This record changed in another session. Reload and try again.",
          {
            revision: error.current.revision,
            record: error.current.record,
          },
        );
      }
      throw error;
    }
  });

  app.post("/api/auth/passkey/options", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    const user = await currentUser(c);
    if (!user) return problem(401, "Sign in required", "Sign in to add a passkey.");
    try {
      const result = await auth.addPasskeyOptions(user);
      setFlow(c, result.flowId);
      return c.json({ options: result.options });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/passkey/verify", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    const user = await currentUser(c);
    if (!user) return problem(401, "Sign in required", "Sign in to add a passkey.");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = registrationResponse.safeParse(body);
    if (!parsed.success) return problem(400, "Invalid passkey", "The passkey response is missing.");
    try {
      await auth.addPasskeyVerify(
        user,
        parsed.data.response as Parameters<PasskeyAuth["addPasskeyVerify"]>[1],
        getCookie(c, FLOW_COOKIE),
      );
      deleteCookie(c, FLOW_COOKIE, { path: "/" });
      return c.json({ ok: true });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/auth/recovery/rotate", async (c) => {
    if (!auth) return problem(503, "Accounts unavailable", "Sign-in is not configured here.");
    const user = await currentUser(c);
    if (!user) return problem(401, "Sign in required", "Sign in to rotate your recovery key.");
    try {
      const code = await auth.rotateRecovery(user);
      return c.json({ recoveryCode: code });
    } catch (error) {
      return authError(c, error);
    }
  });

  app.post("/api/contributions", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = contributionBody.safeParse(body);
    if (!parsed.success) {
      return problem(
        400,
        "Invalid contribution",
        parsed.error.issues[0]?.message ?? "Check the contribution fields.",
      );
    }

    const user = await loadProfile(c.get("user"));
    let slug: string | undefined;
    if (parsed.data.kind === "place") {
      slug = slugify(parsed.data.name!);
      if (EXISTING_PLACE_SLUGS.has(slug) || (await repo.getApprovedPlace(slug))) {
        return problem(
          409,
          "Place already exists",
          "That place already has a page. Submit a correction instead.",
        );
      }
      const pending = await repo.listPendingContributions();
      if (pending.some((contribution) => contribution.slug === slug)) {
        return problem(
          409,
          "Place already submitted",
          "A contribution for that place is already waiting for review.",
        );
      }
    } else {
      const target =
        PLACES.find((place) => place.slug === parsed.data.targetSlug) ??
        (await repo.getApprovedPlace(parsed.data.targetSlug!));
      if (!target) {
        return problem(404, "Place not found", "That place is not published.");
      }
    }

    const contribution = await repo.createContribution(user, {
      ...parsed.data,
      slug,
    });
    return c.json({ contribution }, 201);
  });

  app.get("/api/contributions/mine", async (c) => {
    const user = await loadProfile(c.get("user"));
    return c.json({ contributions: await repo.listContributions(user.id) });
  });

  app.get("/api/contributions/moderation", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot review contributions.");
    }
    return c.json({ contributions: await repo.listPendingContributions() });
  });

  app.post("/api/contributions/:id/review", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot review contributions.");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = reviewBody.safeParse(body);
    if (!parsed.success) {
      return problem(400, "Invalid review", "Choose approve or reject.");
    }
    try {
      const contribution = await repo.reviewContribution(
        c.req.param("id"),
        user,
        parsed.data.status,
        parsed.data.note,
      );
      if (!contribution) {
        return problem(409, "Already reviewed", "This contribution is no longer pending.");
      }
      return c.json({ contribution });
    } catch (error) {
      if (error instanceof Error && /unique|constraint/i.test(error.message)) {
        return problem(409, "Place already exists", "Another approved place uses that name.");
      }
      throw error;
    }
  });

  app.get("/api/candidates/moderation", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot review candidates.");
    }
    const requested = c.req.query("status");
    const parsed = requested
      ? z.enum(CANDIDATE_STATUSES).safeParse(requested)
      : null;
    if (requested && !parsed?.success) {
      return problem(400, "Invalid status", "That candidate status is not known.");
    }
    const candidates = await repo.listCandidates(
      parsed?.success ? (parsed.data as CandidateStatus) : undefined,
    );
    return c.json({ candidates });
  });

  app.post("/api/candidates", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot stage candidates.");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = candidateBody.safeParse(body);
    if (!parsed.success) {
      return problem(
        400,
        "Invalid candidate",
        parsed.error.issues[0]?.message ?? "Check the candidate fields.",
      );
    }

    const known = knownIdentities(await repo.listApprovedPlaces());
    const discovered = buildCandidate(
      parsed.data as unknown as CandidateInput,
      crypto.randomUUID(),
    );
    const normalized = normalizeCandidate(discovered);
    const checked = runCandidateChecks(normalized, known);
    const candidate =
      checked.status === "checks_passed" ? queueCandidate(checked) : checked;
    await repo.createCandidate(candidate);
    return c.json({ candidate }, 201);
  });

  app.post("/api/candidates/:id/review", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot review candidates.");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = candidateReviewBody.safeParse(body);
    if (!parsed.success) {
      return problem(
        400,
        "Invalid review",
        parsed.error.issues[0]?.message ?? "Choose approve, reject or re-verify.",
      );
    }

    const candidate = await repo.getCandidate(c.req.param("id"));
    if (!candidate) return problem(404, "Candidate not found", "No staged candidate has that id.");
    const target = parsed.data.status;
    if (!canTransitionCandidate(candidate.status, target)) {
      return problem(
        409,
        "Invalid transition",
        `A ${candidate.status} candidate cannot become ${target}.`,
      );
    }
    if (
      target === "approved" &&
      (candidate.rejectionReasons.length ||
        candidate.checks.some((entry) => entry.status === "fail"))
    ) {
      return problem(
        409,
        "Checks failed",
        "A candidate with a failing check cannot be approved.",
      );
    }

    const now = new Date().toISOString();
    const updated = {
      ...candidate,
      status: target,
      review: {
        decision: target,
        reviewerId: user.id,
        reviewerName: user.displayName,
        note: parsed.data.note ?? "",
        reviewedAt: now,
      },
      updatedAt: now,
      history: [
        ...candidate.history,
        {
          status: target,
          actorId: user.id,
          actorName: user.displayName,
          note: parsed.data.note,
          at: now,
        },
      ],
    };
    await repo.saveCandidate(updated);
    return c.json({ candidate: updated });
  });

  app.post("/api/candidates/:id/publish", async (c) => {
    const user = await loadProfile(c.get("user"));
    if (!isModerator(user)) {
      return problem(403, "Moderator required", "This account cannot publish candidates.");
    }
    const candidate = await repo.getCandidate(c.req.param("id"));
    if (!candidate) return problem(404, "Candidate not found", "No staged candidate has that id.");
    const issues = candidatePublicationIssues(candidate);
    if (issues.length) {
      return problem(409, "Not ready to publish", issues.join(" "));
    }
    const known = knownIdentities(await repo.listApprovedPlaces());
    if (known.some((identity) => identity.id === candidate.proposedId)) {
      return problem(
        409,
        "Identity already exists",
        `A production identity already uses ${candidate.proposedId}.`,
      );
    }

    const now = new Date().toISOString();
    const published = {
      ...candidate,
      status: "published" as const,
      publication: {
        publishedId: candidate.proposedId,
        publishedAt: now,
        publishedBy: user.id,
      },
      updatedAt: now,
      history: [
        ...candidate.history,
        {
          status: "published" as const,
          actorId: user.id,
          actorName: user.displayName,
          note: "Published after human review.",
          at: now,
        },
      ],
    };
    const place = candidateToPlace(published);
    await repo.publishCandidate(published, place, user);
    return c.json({
      candidate: published,
      place: { id: place.id, name: place.name, type: place.type },
    });
  });

  app.get("/api/community/places", async (c) =>
    c.json({ places: await repo.listApprovedPlaces() }),
  );

  app.get("/api/community/places/:slug", async (c) => {
    const place = await repo.getApprovedPlace(c.req.param("slug"));
    if (!place) return problem(404, "Place not found", "No approved place has that slug.");
    return c.json({ place });
  });

  app.post("/api/community/places/:slug/promote", async (c) => {
    const user = await currentUser(c);
    if (!user) return problem(401, "Sign in required", "Sign in to promote a place.");
    const profile = await loadProfile(user);
    if (!isModerator(profile)) {
      return problem(403, "Moderator required", "This account cannot promote places.");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(400, "Invalid request", "Expected a JSON body.");
    }
    const parsed = promotionBody.safeParse(body);
    if (!parsed.success) {
      return problem(400, "Invalid promotion", "Add an official https source.");
    }
    const place = await repo.promoteApprovedPlace(
      c.req.param("slug"),
      profile,
      parsed.data.sourceUrl,
    );
    if (!place) {
      return problem(404, "Place not found", "Only an approved place can be promoted.");
    }
    return c.json({ place });
  });

  app.delete("/api/me", async (c) => {
    const user = c.get("user");
    if (auth) {
      await auth.deleteAccount(user.id);
    }
    await repo.deleteAccount(user.id);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.body(null, 204);
  });

  app.notFound(() => problem(404, "Not found", "No API route matches this path."));

  app.onError((error) => {
    console.error("Terrane API error", error instanceof Error ? error.message : "unknown");
    return problem(500, "Server error", "The record could not be saved. Try again.");
  });

  return app;
}

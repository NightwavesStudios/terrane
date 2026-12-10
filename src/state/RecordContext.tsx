import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RecordData } from "../types/account";
import type { Units } from "../lib/format";
import {
  ApiError,
  deleteAccount,
  fetchAccount,
  saveRecord,
  signOutNow,
  updateAccountProfile,
} from "../lib/api";
import { uniqueLocations } from "../lib/savedLocations";
import type {
  Profile,
  RecordState,
  SavedLocation,
  UserList,
} from "../types/record";

const UNITS_KEY = "terrane.units.v1";

interface AccountState {
  profile: Profile | null;
  userLists: UserList[];
}

/**
 * The account payload may contain fields written by retired features. They stay
 * opaque and are sent back unchanged so older account data survives a profile
 * or saved-list write.
 */
type LegacyRecord = Omit<RecordState, "profile" | "userLists">;

const EMPTY: AccountState = {
  profile: null,
  userLists: [],
};

const EMPTY_LEGACY = {} as LegacyRecord;

type SyncState = "idle" | "saving" | "saved" | "error";
type Mode = "guest" | "account";

interface RecordContextValue {
  profile: Profile | null;
  units: Units;
  userLists: UserList[];
  hydrated: boolean;
  mode: Mode;
  /** False when this site has no account service, so no sign-in is offered. */
  accountsAvailable: boolean;
  isModerator: boolean;
  syncState: SyncState;
  syncError: string;
  updateProfile: (displayName: string, units: Units) => Promise<void>;
  setUnits: (units: Units) => Promise<void>;
  signOut: () => void;
  createUserList: (
    title: string,
    objectiveSlugs: string[],
    description?: string,
    locations?: SavedLocation[],
  ) => UserList | undefined;
  updateUserList: (
    id: string,
    patch: {
      title?: string;
      description?: string;
      objectiveSlugs?: string[];
      locations?: SavedLocation[];
    },
  ) => void;
  deleteUserList: (id: string) => void;
  deleteRecord: () => Promise<void>;
  retrySync: () => void;
}

const RecordContext = createContext<RecordContextValue | null>(null);

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `list_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function readUnitsPreference(): Units {
  if (typeof window === "undefined") return "imperial";
  try {
    const stored = window.localStorage.getItem(UNITS_KEY);
    return stored === "metric" || stored === "imperial" ? stored : "imperial";
  } catch {
    return "imperial";
  }
}

function storeUnitsPreference(units: Units): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNITS_KEY, units);
  } catch {
    // A blocked storage quota should not prevent the current view from changing.
  }
}

function legacyFrom(record: RecordState): LegacyRecord {
  const legacy = { ...record } as Record<string, unknown>;
  delete legacy.profile;
  delete legacy.userLists;
  return legacy as unknown as LegacyRecord;
}

function recordData(state: AccountState, legacy: LegacyRecord): RecordData {
  return {
    ...legacy,
    userLists: state.userLists,
  } as RecordData;
}

function mergeUserLists(base: UserList[], incoming: UserList[]): UserList[] {
  const merged = new Map(base.map((list) => [list.id, list]));
  for (const list of incoming) merged.set(list.id, list);
  return [...merged.values()];
}

function conflictPayload(error: unknown): { revision: number; record: RecordState } | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const payload = error.payload as { revision?: unknown; record?: unknown } | null;
  if (!payload || typeof payload.revision !== "number" || !payload.record) return null;
  return { revision: payload.revision, record: payload.record as RecordState };
}

export function RecordProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(EMPTY);
  const [localUnits, setLocalUnits] = useState<Units>(readUnitsPreference);
  const [mode, setMode] = useState<Mode>("guest");
  const [isModerator, setIsModerator] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [accountsAvailable, setAccountsAvailable] = useState(true);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [syncError, setSyncError] = useState("");
  const [saveTick, setSaveTick] = useState(0);

  const stateRef = useRef(state);
  const legacyRef = useRef<LegacyRecord>(EMPTY_LEGACY);
  const modeRef = useRef(mode);
  const hydratedRef = useRef(hydrated);
  const revisionRef = useRef(0);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    hydratedRef.current = hydrated;
  }, [hydrated]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const account = await fetchAccount();
        if (cancelled) return;
        setAccountsAvailable(true);
        if (!account) {
          setMode("guest");
          setIsModerator(false);
          setState(EMPTY);
          legacyRef.current = EMPTY_LEGACY;
          setSyncState("idle");
          return;
        }
        revisionRef.current = account.revision;
        legacyRef.current = legacyFrom(account.record);
        stateRef.current = {
          profile: account.record.profile,
          userLists: account.record.userLists ?? [],
        };
        setState(stateRef.current);
        if (account.record.profile) {
          setLocalUnits(account.record.profile.units);
          storeUnitsPreference(account.record.profile.units);
        }
        setMode("account");
        setIsModerator(account.moderator === true);
        setSyncState("saved");
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) {
          setAccountsAvailable(false);
        }
        if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
          setMode("guest");
          setIsModerator(false);
          setState(EMPTY);
          legacyRef.current = EMPTY_LEGACY;
        } else {
          setMode("guest");
          setIsModerator(false);
          setState(EMPTY);
          legacyRef.current = EMPTY_LEGACY;
          setSyncState("error");
          setSyncError(
            error instanceof Error
              ? error.message
              : "The account service could not be reached.",
          );
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setSaveTick((value) => value + 1);
  }, []);

  flushRef.current = async () => {
    if (
      !hydratedRef.current ||
      modeRef.current !== "account" ||
      !dirtyRef.current ||
      inFlightRef.current
    ) {
      return;
    }

    const snapshot = stateRef.current;
    dirtyRef.current = false;
    inFlightRef.current = true;
    setSyncState("saving");

    try {
      const result = await saveRecord(
        recordData(snapshot, legacyRef.current),
        revisionRef.current,
      );
      revisionRef.current = result.revision;
      setSyncState("saved");
      setSyncError("");
    } catch (error) {
      const conflict = conflictPayload(error);
      if (conflict) {
        legacyRef.current = legacyFrom(conflict.record);
        const merged: AccountState = {
          profile: snapshot.profile,
          userLists: mergeUserLists(
            conflict.record.userLists ?? [],
            snapshot.userLists,
          ),
        };
        revisionRef.current = conflict.revision;
        stateRef.current = merged;
        setState(merged);
        dirtyRef.current = true;
        setSyncError("This account changed in another session. Both copies were merged.");
        setSyncState("saving");
      } else if (error instanceof ApiError && error.status === 401) {
        modeRef.current = "guest";
        setMode("guest");
        setState(EMPTY);
        legacyRef.current = EMPTY_LEGACY;
        setSyncState("idle");
        setSyncError("Your session expired. Sign in again to keep syncing.");
      } else {
        dirtyRef.current = true;
        setSyncState("error");
        setSyncError(
          error instanceof Error ? error.message : "The account could not be saved.",
        );
      }
    } finally {
      inFlightRef.current = false;
      if (dirtyRef.current && modeRef.current === "account") {
        window.setTimeout(() => void flushRef.current(), 600);
      }
    }
  };

  useEffect(() => {
    if (!hydrated || mode !== "account" || !dirtyRef.current) return;
    const timer = window.setTimeout(() => void flushRef.current(), 350);
    return () => window.clearTimeout(timer);
  }, [state, mode, hydrated, saveTick]);

  const retrySync = useCallback(() => {
    setSyncError("");
    setSyncState("saving");
    markDirty();
  }, [markDirty]);

  const updateProfile = useCallback(
    async (displayName: string, units: Units) => {
      if (!stateRef.current.profile) throw new Error("Sign in to edit the profile.");
      const result = await updateAccountProfile({ displayName, units });
      setState((current) => ({ ...current, profile: result.profile }));
      setLocalUnits(result.profile.units);
      storeUnitsPreference(result.profile.units);
    },
    [],
  );

  const setUnits = useCallback(async (units: Units) => {
    setLocalUnits(units);
    storeUnitsPreference(units);

    const current = stateRef.current.profile;
    if (!current || current.units === units) return;

    const previous = current.units;
    setState((value) =>
      value.profile ? { ...value, profile: { ...value.profile, units } } : value,
    );
    try {
      const result = await updateAccountProfile({ units });
      setState((value) =>
        value.profile ? { ...value, profile: result.profile } : value,
      );
    } catch (error) {
      setState((value) =>
        value.profile
          ? { ...value, profile: { ...value.profile, units: previous } }
          : value,
      );
      throw error;
    }
  }, []);

  const signOut = useCallback(() => {
    void signOutNow()
      .catch(() => undefined)
      .finally(() => window.location.assign("/"));
  }, []);

  const createUserList = useCallback(
    (
      title: string,
      objectiveSlugs: string[],
      description?: string,
      locations: SavedLocation[] = [],
    ) => {
      if (!stateRef.current.profile) return undefined;
      const now = new Date().toISOString();
      const savedLocations = uniqueLocations(locations);
      const list: UserList = {
        id: newId(),
        title: title.trim(),
        description: description?.trim() || undefined,
        objectiveSlugs: [...new Set(objectiveSlugs)],
        ...(savedLocations.length ? { locations: savedLocations } : {}),
        createdAt: now,
        updatedAt: now,
      };
      setState((current) => ({
        ...current,
        userLists: [...current.userLists, list],
      }));
      markDirty();
      return list;
    },
    [markDirty],
  );

  const updateUserList = useCallback(
    (
      id: string,
      patch: {
        title?: string;
        description?: string;
        objectiveSlugs?: string[];
        locations?: SavedLocation[];
      },
    ) => {
      setState((current) => ({
        ...current,
        userLists: current.userLists.map((list) => {
          if (list.id !== id) return list;
          const nextLocations =
            patch.locations === undefined
              ? list.locations
              : uniqueLocations(patch.locations);
          return {
            ...list,
            title: patch.title?.trim() || list.title,
            description:
              patch.description === undefined
                ? list.description
                : patch.description.trim() || undefined,
            objectiveSlugs:
              patch.objectiveSlugs === undefined
                ? list.objectiveSlugs
                : [...new Set(patch.objectiveSlugs)],
            locations:
              nextLocations && nextLocations.length
                ? nextLocations
                : undefined,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
      markDirty();
    },
    [markDirty],
  );

  const deleteUserList = useCallback(
    (id: string) => {
      setState((current) => ({
        ...current,
        userLists: current.userLists.filter((list) => list.id !== id),
      }));
      markDirty();
    },
    [markDirty],
  );

  const deleteRecord = useCallback(async () => {
    if (modeRef.current === "account") {
      await deleteAccount();
      window.location.assign("/");
      return;
    }
    setState(EMPTY);
    legacyRef.current = EMPTY_LEGACY;
  }, []);

  const units = state.profile?.units ?? localUnits;

  const value = useMemo<RecordContextValue>(
    () => ({
      profile: state.profile,
      units,
      userLists: state.userLists,
      hydrated,
      mode,
      accountsAvailable,
      isModerator,
      syncState,
      syncError,
      updateProfile,
      setUnits,
      signOut,
      createUserList,
      updateUserList,
      deleteUserList,
      deleteRecord,
      retrySync,
    }),
    [
      state.profile,
      state.userLists,
      units,
      hydrated,
      mode,
      accountsAvailable,
      isModerator,
      syncState,
      syncError,
      updateProfile,
      setUnits,
      signOut,
      createUserList,
      updateUserList,
      deleteUserList,
      deleteRecord,
      retrySync,
    ],
  );

  return <RecordContext.Provider value={value}>{children}</RecordContext.Provider>;
}

export function useRecord(): RecordContextValue {
  const value = useContext(RecordContext);
  if (!value) throw new Error("useRecord must be used inside RecordProvider");
  return value;
}

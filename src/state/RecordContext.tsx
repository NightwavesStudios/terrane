import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Units } from "../lib/format";
import {
  userStore,
  type SavedList,
  type StorageStatus,
} from "../lib/userStore";
import type {
  Profile,
  SavedLocation,
  UserList,
} from "../types/record";

const UNITS_KEY = "terrane.units.v1";

type SyncState = "idle" | "saving" | "saved" | "error";
type Mode = "guest" | "account";

interface RecordContextValue {
  /** Always null: this site has no accounts, and saving needs none. */
  profile: Profile | null;
  units: Units;
  userLists: UserList[];
  hydrated: boolean;
  mode: Mode;
  /** False: this site has no account service, so no sign-in is offered. */
  accountsAvailable: boolean;
  isModerator: boolean;
  syncState: SyncState;
  syncError: string;
  /** How well this browser keeps a save, for one short line on the page. */
  storage: StorageStatus;
  updateProfile: (displayName: string, units: Units) => Promise<void>;
  setUnits: (units: Units) => Promise<void>;
  signOut: () => void;
  createUserList: (
    title: string,
    objectiveSlugs: string[],
    description?: string,
    locations?: SavedLocation[],
  ) => UserList;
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
  /** Put a list back as it was, for one-tap undo. */
  restoreUserList: (list: UserList, index?: number) => void;
  deleteRecord: () => Promise<void>;
  retrySync: () => void;
}

const RecordContext = createContext<RecordContextValue | null>(null);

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

/** Saved-list fields of the page types, built from one store list. */
function toUserList(list: SavedList): UserList {
  return {
    id: list.id,
    title: list.title,
    description: list.note,
    objectiveSlugs: list.objectives,
    locations: list.places.length ? list.places : undefined,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
  };
}

/** The store fields, rebuilt from one page list, for an undo. */
function fromUserList(list: UserList): SavedList {
  return {
    id: list.id,
    title: list.title,
    ...(list.description ? { note: list.description } : {}),
    objectives: [...list.objectiveSlugs],
    places: (list.locations ?? []).map((place) => ({
      kind: place.kind,
      slug: place.slug,
      name: place.name,
    })),
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
  };
}

function peakTarget(slug: string) {
  return { kind: "peak" as const, slug, name: slug };
}

/**
 * Saved places and lists for the whole app. The data lives in `userStore`; this
 * context only mirrors it into React state and maps it to the page types.
 */
export function RecordProvider({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState<SavedList[]>(() => userStore.listLists());
  const [storage, setStorage] = useState<StorageStatus>(() =>
    userStore.storageStatus(),
  );
  const [localUnits, setLocalUnits] = useState<Units>(readUnitsPreference);

  useEffect(
    () =>
      userStore.subscribe(() => {
        setLists(userStore.listLists());
        setStorage(userStore.storageStatus());
      }),
    [],
  );

  const setUnits = useCallback(async (units: Units) => {
    setLocalUnits(units);
    storeUnitsPreference(units);
  }, []);

  const updateProfile = useCallback(async () => {
    throw new Error("This site has no accounts.");
  }, []);

  const signOut = useCallback(() => {
    /* No session exists, so there is nothing to end. */
  }, []);

  const createUserList = useCallback(
    (
      title: string,
      objectiveSlugs: string[],
      description?: string,
      locations: SavedLocation[] = [],
    ) =>
      toUserList(
        userStore.createList(title, {
          note: description,
          targets: [
            ...objectiveSlugs.map(peakTarget),
            ...locations.map((place) => ({
              kind: place.kind,
              slug: place.slug,
              name: place.name,
            })),
          ],
        }),
      ),
    [],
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
      if (patch.title !== undefined) userStore.renameList(id, patch.title);
      if (patch.description !== undefined) {
        userStore.setListNote(id, patch.description);
      }
      if (patch.objectiveSlugs === undefined && patch.locations === undefined) {
        return;
      }
      const current = userStore.getList(id);
      if (!current) return;
      const objectives = [...new Set(patch.objectiveSlugs ?? current.objectives)];
      const places = patch.locations ?? current.places;
      for (const slug of current.objectives) {
        if (!objectives.includes(slug)) {
          userStore.removePlaceFromList(id, peakTarget(slug));
        }
      }
      for (const place of current.places) {
        if (
          !places.some(
            (next) => next.kind === place.kind && next.slug === place.slug,
          )
        ) {
          userStore.removePlaceFromList(id, place);
        }
      }
      for (const slug of objectives) {
        userStore.addPlaceToList(id, peakTarget(slug));
      }
      for (const place of places) {
        userStore.addPlaceToList(id, place);
      }
    },
    [],
  );

  const deleteUserList = useCallback((id: string) => {
    userStore.deleteList(id);
  }, []);

  const restoreUserList = useCallback((list: UserList, index?: number) => {
    userStore.restoreList(fromUserList(list), index);
  }, []);

  const deleteRecord = useCallback(async () => {
    for (const list of userStore.listLists()) userStore.deleteList(list.id);
  }, []);

  const retrySync = useCallback(() => {
    /* Every change is already written to the store. */
  }, []);

  const userLists = useMemo(() => lists.map(toUserList), [lists]);

  const value = useMemo<RecordContextValue>(
    () => ({
      profile: null,
      units: localUnits,
      userLists,
      hydrated: true,
      mode: "guest",
      accountsAvailable: false,
      isModerator: false,
      syncState: "idle",
      syncError: "",
      storage,
      updateProfile,
      setUnits,
      signOut,
      createUserList,
      updateUserList,
      deleteUserList,
      restoreUserList,
      deleteRecord,
      retrySync,
    }),
    [
      localUnits,
      userLists,
      storage,
      updateProfile,
      setUnits,
      signOut,
      createUserList,
      updateUserList,
      deleteUserList,
      restoreUserList,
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

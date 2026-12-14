import type { SavedLocationKind, SaveTarget } from "../types/record";

/**
 * The one module that reads and writes saved places and lists.
 *
 * Every page goes through the `UserStore` interface below, and nothing else
 * touches storage. Today the only implementation is `createLocalUserStore`,
 * which keeps the data in this browser. A database implementation can sit
 * behind the same interface later: write a factory with the same methods and
 * change the `userStore` line at the bottom of this file. No page changes.
 *
 * The stored shape carries `schemaVersion`. A read of older data runs
 * `migrate`, so a later shape change can move old saves forward instead of
 * dropping them.
 */

/** The shape version written into local storage. Raise it with a migration. */
export const USER_STORE_SCHEMA_VERSION = 1;

/** The one local storage key. It holds every saved place and every list. */
const STORAGE_KEY = "terrane.user-store";

/**
 * How well saves are kept: "ready" when each write reaches the browser store,
 * "blocked" when the browser refuses storage (private mode, disabled storage),
 * and "full" when the browser storage quota is used up. A blocked or full
 * store keeps the change in memory for this page view and never throws.
 */
export type StorageStatus = "ready" | "blocked" | "full";

/** One saved catalogue place. */
export interface SavedPlace {
  kind: SavedLocationKind;
  slug: string;
  name: string;
}

/** One saved list. A peak or route saves as an objective slug. */
export interface SavedList {
  id: string;
  title: string;
  /** The one note a saved list carries today: the list description. */
  note?: string;
  objectives: string[];
  places: SavedPlace[];
  createdAt: string;
  updatedAt: string;
}

/** A target to add: a place, or a peak or route that saves as a slug. */
export type StoreTarget = SaveTarget;

export interface UserStore {
  /** True when a list already holds this target. */
  isSaved(target: StoreTarget): boolean;
  /** Save the target to a list, creating "Want to go" when none exists. */
  savePlace(target: StoreTarget): void;
  /** Remove the target from every list. */
  removeSavedPlace(target: StoreTarget): void;
  /** Every saved place once, across all lists. */
  listSavedPlaces(): SavedPlace[];
  /** Every list, oldest first. */
  listLists(): SavedList[];
  /** One list, or undefined when the id is unknown. */
  getList(id: string): SavedList | undefined;
  /** Create a list and return it. A blank title becomes "Saved places". */
  createList(
    title: string,
    init?: { note?: string; targets?: StoreTarget[] },
  ): SavedList;
  /** Give a list a new title. A blank title keeps the old one. */
  renameList(id: string, title: string): void;
  /** Set the list note. A blank note removes it. */
  setListNote(id: string, note: string): void;
  /** Add one target to one list. A target already there is left alone. */
  addPlaceToList(listId: string, target: StoreTarget): void;
  /** Remove one target from one list. */
  removePlaceFromList(listId: string, target: StoreTarget): void;
  /** Remove a whole list. */
  deleteList(id: string): void;
  /**
   * Put a list back exactly as it was, for one-tap undo. A known id is replaced
   * in place; an unknown one is inserted at `index`. The stored shape is the
   * same, so this needs no schema change.
   */
  restoreList(list: SavedList, index?: number): void;
  /** Storage health, so a page can say one short sentence about it. */
  storageStatus(): StorageStatus;
  /** Call the listener after every change. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

interface StoredData {
  schemaVersion: number;
  lists: SavedList[];
}

interface StoredInput {
  schemaVersion?: unknown;
  lists?: unknown;
  /** Field names a build before the schema version may have written. */
  userLists?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function slugList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const slugs = new Set<string>();
  for (const entry of value) {
    const slug = text(entry);
    if (slug) slugs.add(slug);
  }
  return [...slugs];
}

function placeList(value: unknown): SavedPlace[] {
  if (!Array.isArray(value)) return [];
  const places = new Map<string, SavedPlace>();
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const kind = text(entry.kind) as SavedLocationKind;
    const slug = text(entry.slug);
    const name = text(entry.name);
    if (!kind || !slug || !name) continue;
    places.set(`${kind}:${slug}`, { kind, slug, name });
  }
  return [...places.values()];
}

/**
 * Read one stored list. The older field names (`objectiveSlugs`, `locations`,
 * `description`) are accepted here, so version 0 data keeps its contents.
 */
function readList(value: unknown): SavedList | null {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  const title = text(value.title);
  if (!id || !title) return null;
  const note = text(value.note) || text(value.description);
  const createdAt = text(value.createdAt) || new Date().toISOString();
  const updatedAt = text(value.updatedAt) || createdAt;
  return {
    id,
    title,
    ...(note ? { note } : {}),
    objectives: slugList(value.objectives ?? value.objectiveSlugs),
    places: placeList(value.places ?? value.locations),
    createdAt,
    updatedAt,
  };
}

/**
 * Move stored data to `USER_STORE_SCHEMA_VERSION`. A payload without a version
 * number is version 0. Data from a newer build is left alone and read as empty,
 * so this build never rewrites a shape it does not know.
 */
function migrate(payload: unknown): SavedList[] {
  if (!isRecord(payload)) return [];
  const stored = payload as StoredInput;
  const version =
    typeof stored.schemaVersion === "number" ? stored.schemaVersion : 0;
  if (version > USER_STORE_SCHEMA_VERSION) return [];
  const rawLists = Array.isArray(stored.lists)
    ? stored.lists
    : Array.isArray(stored.userLists)
      ? stored.userLists
      : [];
  return rawLists
    .map(readList)
    .filter((list): list is SavedList => list !== null);
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `list_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function isQuotaError(error: unknown): boolean {
  const name = isRecord(error) ? String(error.name ?? "") : "";
  const code = isRecord(error) ? Number(error.code) : Number.NaN;
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014
  );
}

function holdsTarget(list: SavedList, target: StoreTarget): boolean {
  if (target.kind === "peak") return list.objectives.includes(target.slug);
  return list.places.some(
    (place) => place.kind === target.kind && place.slug === target.slug,
  );
}

function withoutTarget(list: SavedList, target: StoreTarget): SavedList {
  if (target.kind === "peak") {
    return {
      ...list,
      objectives: list.objectives.filter((slug) => slug !== target.slug),
    };
  }
  return {
    ...list,
    places: list.places.filter(
      (place) => !(place.kind === target.kind && place.slug === target.slug),
    ),
  };
}

function withTarget(list: SavedList, target: StoreTarget): SavedList {
  if (holdsTarget(list, target)) return list;
  if (target.kind === "peak") {
    return { ...list, objectives: [...list.objectives, target.slug] };
  }
  const name = target.name.trim();
  if (!name) return list;
  return {
    ...list,
    places: [...list.places, { kind: target.kind, slug: target.slug, name }],
  };
}

/**
 * The browser local storage implementation. It reads once, keeps the lists in
 * memory, and writes the whole shape after every change. A storage that is
 * blocked or full leaves the page working from memory.
 */
export function createLocalUserStore(): UserStore {
  let lists: SavedList[] | null = null;
  let status: StorageStatus = "ready";
  const listeners = new Set<() => void>();

  function browserStorage(): Storage | null {
    try {
      if (typeof window === "undefined" || !window.localStorage) return null;
      return window.localStorage;
    } catch {
      /* Some browsers throw on the property itself in private mode. */
      return null;
    }
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function load(): SavedList[] {
    if (lists) return lists;
    const store = browserStorage();
    if (!store) {
      status = "blocked";
      lists = [];
      return lists;
    }
    let raw: string | null = null;
    try {
      raw = store.getItem(STORAGE_KEY);
    } catch {
      status = "blocked";
      lists = [];
      return lists;
    }
    if (!raw) {
      lists = [];
      return lists;
    }
    try {
      lists = migrate(JSON.parse(raw));
    } catch {
      /* Unreadable data is not data. Keep the page up and start clean. */
      lists = [];
    }
    return lists;
  }

  function write(next: SavedList[]): void {
    lists = next;
    const store = browserStorage();
    if (!store) {
      status = "blocked";
      notify();
      return;
    }
    const data: StoredData = {
      schemaVersion: USER_STORE_SCHEMA_VERSION,
      lists: next,
    };
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(data));
      status = "ready";
    } catch (error) {
      status = isQuotaError(error) ? "full" : "blocked";
    }
    notify();
  }

  function update(id: string, change: (list: SavedList) => SavedList): void {
    const current = load();
    let changed = false;
    const next = current.map((list) => {
      if (list.id !== id) return list;
      const updated = change(list);
      if (updated === list) return list;
      changed = true;
      return { ...updated, updatedAt: new Date().toISOString() };
    });
    if (changed) write(next);
  }

  function newList(title: string, init?: { note?: string; targets?: StoreTarget[] }): SavedList {
    const now = new Date().toISOString();
    const note = init?.note?.trim() ?? "";
    let list: SavedList = {
      id: newId(),
      title: title.trim() || "Saved places",
      ...(note ? { note } : {}),
      objectives: [],
      places: [],
      createdAt: now,
      updatedAt: now,
    };
    for (const target of init?.targets ?? []) list = withTarget(list, target);
    return list;
  }

  return {
    isSaved(target) {
      return load().some((list) => holdsTarget(list, target));
    },

    savePlace(target) {
      const current = load();
      const first = current[0];
      if (!first) {
        write([newList("Want to go", { targets: [target] })]);
        return;
      }
      update(first.id, (list) => withTarget(list, target));
    },

    removeSavedPlace(target) {
      const current = load();
      if (!current.some((list) => holdsTarget(list, target))) return;
      write(current.map((list) => withoutTarget(list, target)));
    },

    listSavedPlaces() {
      const places = new Map<string, SavedPlace>();
      for (const list of load()) {
        for (const place of list.places) {
          places.set(`${place.kind}:${place.slug}`, place);
        }
      }
      return [...places.values()];
    },

    listLists() {
      return [...load()];
    },

    getList(id) {
      return load().find((list) => list.id === id);
    },

    createList(title, init) {
      const list = newList(title, init);
      write([...load(), list]);
      return list;
    },

    renameList(id, title) {
      const next = title.trim();
      if (!next) return;
      update(id, (list) =>
        list.title === next ? list : { ...list, title: next },
      );
    },

    setListNote(id, note) {
      const next = note.trim();
      update(id, (list) => {
        if ((list.note ?? "") === next) return list;
        return { ...list, note: next || undefined };
      });
    },

    addPlaceToList(listId, target) {
      update(listId, (list) => withTarget(list, target));
    },

    removePlaceFromList(listId, target) {
      update(listId, (list) =>
        holdsTarget(list, target) ? withoutTarget(list, target) : list,
      );
    },

    deleteList(id) {
      const current = load();
      if (!current.some((list) => list.id === id)) return;
      write(current.filter((list) => list.id !== id));
    },

    restoreList(list, index) {
      const current = load();
      const at = current.findIndex((entry) => entry.id === list.id);
      const next = [...current];
      if (at >= 0) {
        next[at] = { ...list, updatedAt: new Date().toISOString() };
      } else {
        const position = Math.max(0, Math.min(index ?? next.length, next.length));
        next.splice(position, 0, list);
      }
      write(next);
    },

    storageStatus() {
      load();
      return status;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The one store the site uses. To swap in a database later, replace the value
 * of this line with a factory that implements `UserStore`; the interface, the
 * pages and the stored schema version stay the same.
 */
export const userStore: UserStore = createLocalUserStore();

/**
 * Deterministic activity evidence for the climbing catalogue.
 *
 * OpenBeta publishes areas and an aggregate of the climbs recorded under each
 * one. A record is activity-backed when it, or a published descendant, carries
 * at least one recorded climb. This is source evidence, not a route inventory:
 * it says the source records climbing under the area, not how many routes are
 * there or whether they are open.
 *
 * A verified record is also treated as activity evidence so its parent areas
 * stay published and the hierarchy never points at a suppressed parent.
 */

/** Build the parent/child maps once for a whole snapshot. */
export function indexClimbingRows(rows) {
  const byKey = new Map();
  const children = new Map();
  const recordedDirect = new Set();

  for (const row of rows) {
    const key = row[1];
    const parentKey = row[7];
    if (typeof key !== "string" || !key) continue;
    byKey.set(key, row);
    if (Array.isArray(row[9]) && row[9].length > 0) recordedDirect.add(key);
    if (parentKey) {
      const siblings = children.get(parentKey);
      if (siblings) siblings.push(key);
      else children.set(parentKey, [key]);
    }
  }

  return { byKey, children, recordedDirect };
}

function memoizedDescendantCheck(children, direct, predicate) {
  const memo = new Map();
  const visiting = new Set();

  function check(key) {
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    if (direct.has(key) || predicate?.(key)) {
      memo.set(key, true);
      return true;
    }
    if (visiting.has(key)) {
      memo.set(key, false);
      return false;
    }
    visiting.add(key);
    let found = false;
    for (const child of children.get(key) ?? []) {
      if (check(child)) {
        found = true;
        break;
      }
    }
    visiting.delete(key);
    memo.set(key, found);
    return found;
  }

  return check;
}

/** Keys with a recorded climb in their own row or in a descendant. */
export function buildRecordedIndex(rows) {
  const { children, recordedDirect } = indexClimbingRows(rows);
  const recorded = memoizedDescendantCheck(children, recordedDirect);
  return {
    hasRecorded(key) {
      return recorded(key);
    },
  };
}

/**
 * Keys with recorded-climb or independent-verification evidence in their own
 * row or in a descendant. `verifiedKeys` may be a Set or an iterable.
 */
export function buildActivityIndex(rows, verifiedKeys = []) {
  const { children, recordedDirect } = indexClimbingRows(rows);
  const verified = verifiedKeys instanceof Set ? verifiedKeys : new Set(verifiedKeys);
  const recorded = memoizedDescendantCheck(children, recordedDirect);
  const active = memoizedDescendantCheck(
    children,
    recordedDirect,
    (key) => verified.has(key),
  );
  return {
    hasActivity(key) {
      return active(key);
    },
    hasRecorded(key) {
      return recorded(key);
    },
  };
}

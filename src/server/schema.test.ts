import { describe, expect, it } from "vitest";
import type { D1Database, D1PreparedStatement } from "./d1";
import { ensureSchema } from "./schema";

function fakeDatabase(failures: number) {
  let batches = 0;
  const statement: D1PreparedStatement = {
    bind: () => statement,
    first: async () => null,
    run: async () => ({ success: true }),
    all: async () => ({ success: true, results: [] }),
  };
  const db: D1Database = {
    prepare: () => statement,
    async batch() {
      batches += 1;
      if (batches <= failures) throw new Error("transient schema failure");
      return [];
    },
  };
  return { db, batches: () => batches };
}

describe("ensureSchema", () => {
  it("retries after a failed schema batch instead of caching the rejection", async () => {
    const { db, batches } = fakeDatabase(1);
    await expect(ensureSchema(db)).rejects.toThrow("transient schema failure");
    await expect(ensureSchema(db)).resolves.toBeUndefined();
    expect(batches()).toBe(2);
  });

  it("runs the schema batch once while it succeeds", async () => {
    const { db, batches } = fakeDatabase(0);
    await Promise.all([ensureSchema(db), ensureSchema(db)]);
    await ensureSchema(db);
    expect(batches()).toBe(1);
  });
});

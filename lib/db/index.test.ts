import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { entries } from "./schema";

describe("lib/db", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("can be imported without DATABASE_URL, as next build does", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const mod = await import("./index");
    expect(typeof mod.getDb).toBe("function");
  });

  it("throws a clear error on first use when DATABASE_URL is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { db } = await import("./index");
    expect(() => db.select).toThrow("DATABASE_URL environment variable is not defined");
  });

  it("creates one client and forwards query builders to it", async () => {
    // A syntactically valid URL; building SQL never opens a connection.
    vi.stubEnv("DATABASE_URL", "postgresql://kiv:kiv@localhost:5432/kiv_test");
    const { db, getDb } = await import("./index");

    expect(getDb()).toBe(getDb());

    const query = db
      .select({ id: entries.id })
      .from(entries)
      .where(eq(entries.userId, "user-1"))
      .toSQL();

    expect(query.sql).toBe('select "id" from "entries" where "entries"."user_id" = $1');
    expect(query.params).toEqual(["user-1"]);
  });
});

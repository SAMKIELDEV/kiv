import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

function createDb(url: string) {
  return drizzle(neon(url));
}

export type Database = ReturnType<typeof createDb>;

let client: Database | undefined;

/**
 * Returns the database client, creating it on first use.
 *
 * `next build` imports every route while it collects page data, so a client
 * created at import time made the build fail wherever DATABASE_URL was not
 * set. Creating it on first use keeps the build independent of secrets and
 * still fails loudly on the first real query when the variable is missing.
 */
export function getDb(): Database {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL environment variable is not defined");
    }
    client = createDb(url);
  }
  return client;
}

/**
 * The same client as getDb(), usable as `db.select()...` without calling a
 * function first. Every property read is forwarded to the real client, and
 * methods are bound to it, so query builders behave exactly as before.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

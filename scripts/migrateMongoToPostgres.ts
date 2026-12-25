/**
 * One-off: copy Kiv's MongoDB data into Postgres before the first Postgres
 * deploy. Read docs/migrations/mongo-to-postgres.md before running it.
 *
 * Dry run (the default; reads both databases, writes nothing):
 *   pnpm migrate:mongo
 *
 * Apply (writes to Postgres):
 *   CONFIRM_DATABASE_HOST=<host of DATABASE_URL> pnpm migrate:mongo --apply
 *
 * Applying refuses to run when rows already exist in Postgres for the same
 * keys (a collision), unless --skip-conflicts is passed, in which case the
 * Postgres rows are kept and the Mongo copies are skipped. Output holds counts
 * and opaque user IDs only: no notes, prompts or email addresses.
 */
import { MongoClient } from "mongodb";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { entries, subscriptions, users } from "../lib/db/schema";
import { parseMigrationArgs, MIGRATION_USAGE } from "./migrate/args";
import {
  buildPlan,
  formatPlan,
  hasConflicts,
  type ExistingKeys,
  type MongoEntryDoc,
  type MongoSubscriptionDoc,
  type MongoUserDoc,
} from "./migrate/plan";

let parsedArgs;
try {
  parsedArgs = parseMigrationArgs(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  console.error(MIGRATION_USAGE);
  process.exit(1);
}
if (parsedArgs.help) {
  console.log(MIGRATION_USAGE);
  process.exit(0);
}
const APPLY = parsedArgs.apply;
const SKIP_CONFLICTS = parsedArgs.skipConflicts;
const BATCH_SIZE = 200;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function chunks<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  const databaseUrl = process.env.DATABASE_URL;
  if (!mongoUri) fail("MONGODB_URI is required.");
  if (!databaseUrl) fail("DATABASE_URL is required.");

  let pgHost: string;
  try {
    pgHost = new URL(databaseUrl).hostname;
  } catch {
    fail("DATABASE_URL is not a valid URL.");
  }
  if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) fail("MONGODB_URI must start with mongodb:// or mongodb+srv://.");
  console.log(`Mode: ${APPLY ? "APPLY (writes to Postgres)" : "dry run (writes nothing)"}`);
  console.log(`Postgres host: ${pgHost}`);
  if (APPLY && process.env.CONFIRM_DATABASE_HOST !== pgHost) {
    fail(`Refusing to write. Set CONFIRM_DATABASE_HOST=${pgHost} to confirm this is the target database.`);
  }

  const db = drizzle(neon(databaseUrl));
  const mongo = new MongoClient(mongoUri);
  await mongo.connect();

  try {
    const mdb = mongo.db();
    // Collection names are mongoose's plurals of the old User, Entry and
    // Subscription models.
    const [mongoUsers, mongoEntries, mongoSubs] = await Promise.all([
      mdb.collection<MongoUserDoc>("users").find({}).toArray(),
      mdb.collection<MongoEntryDoc>("entries").find({}).toArray(),
      mdb.collection<MongoSubscriptionDoc>("subscriptions").find({}).toArray(),
    ]);

    const countPostgres = async () => {
      const [u, e, s] = await Promise.all([
        db.select({ userId: users.userId }).from(users),
        db.select({ userId: entries.userId, date: entries.date }).from(entries),
        db.select({ userId: subscriptions.userId }).from(subscriptions),
      ]);
      return { u, e, s };
    };

    const before = await countPostgres();
    const existing: ExistingKeys = {
      userIds: new Set(before.u.map((r) => r.userId)),
      entryKeys: new Set(before.e.map((r) => `${r.userId}|${r.date}`)),
      subscriptionUserIds: new Set(before.s.map((r) => r.userId)),
    };

    console.log(
      `Mongo: ${mongoUsers.length} users, ${mongoEntries.length} entries, ${mongoSubs.length} subscriptions`,
    );
    console.log(
      `Postgres now: ${before.u.length} users, ${before.e.length} entries, ${before.s.length} subscriptions`,
    );

    const plan = buildPlan({ users: mongoUsers, entries: mongoEntries, subscriptions: mongoSubs }, existing);
    console.log("\nPlan\n----");
    console.log(formatPlan(plan));

    if (!APPLY) {
      console.log("\nDry run complete. Nothing was written.");
      if (hasConflicts(plan)) console.log("Collisions were found; see the plan above before applying.");
      return;
    }

    if (hasConflicts(plan) && !SKIP_CONFLICTS) {
      fail(
        "\nCollisions found: some rows already exist in Postgres. Resolve them first, or re-run with " +
          "--skip-conflicts to keep the Postgres rows and skip the Mongo copies.",
      );
    }

    // onConflictDoNothing also covers rows written between planning and now.
    for (const batch of chunks(plan.users.insert, BATCH_SIZE)) {
      await db.insert(users).values(batch).onConflictDoNothing();
    }
    for (const batch of chunks(plan.entries.insert, BATCH_SIZE)) {
      await db.insert(entries).values(batch).onConflictDoNothing();
    }
    for (const batch of chunks(plan.subscriptions.insert, BATCH_SIZE)) {
      await db.insert(subscriptions).values(batch).onConflictDoNothing();
    }

    const after = await countPostgres();
    const expected = {
      u: before.u.length + plan.users.insert.length,
      e: before.e.length + plan.entries.insert.length,
      s: before.s.length + plan.subscriptions.insert.length,
    };
    console.log(
      `\nPostgres after: ${after.u.length} users, ${after.e.length} entries, ${after.s.length} subscriptions`,
    );
    if (after.u.length !== expected.u || after.e.length !== expected.e || after.s.length !== expected.s) {
      fail(
        `Counts differ from the plan (expected ${expected.u} users, ${expected.e} entries, ` +
          `${expected.s} subscriptions). Something wrote to Postgres during the run; investigate before deploying.`,
      );
    }
    console.log("Migration applied and verified.");
  } finally {
    await mongo.close();
  }
}

main().catch((err) => {
  fail(`Migration failed: ${err instanceof Error ? err.message : String(err)}`);
});

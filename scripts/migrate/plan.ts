/**
 * Pure planning for the one-off Mongo-to-Postgres data migration.
 *
 * Takes the raw Mongo documents plus the keys already present in Postgres and
 * works out exactly what would be written, what would be skipped and why. The
 * runner (scripts/migrateMongoToPostgres.ts) prints this plan in dry-run mode
 * and only writes when asked to. Nothing in this file touches a database.
 */

export interface MongoUserDoc {
  userId?: unknown;
  name?: unknown;
  email?: unknown;
  reminderTime?: unknown;
  reminderTimezone?: unknown;
  reminderChannels?: unknown;
  lastNotifiedDate?: unknown;
  createdAt?: unknown;
}

export interface MongoEntryDoc {
  userId?: unknown;
  date?: unknown;
  mood?: unknown;
  prompt?: unknown;
  promptResponse?: unknown;
  note?: unknown;
  factors?: unknown;
  createdAt?: unknown;
}

export interface MongoSubscriptionDoc {
  userId?: unknown;
  subscription?: unknown;
  createdAt?: unknown;
}

export interface UserRow {
  userId: string;
  name: string;
  email: string;
  reminderTime: string | null;
  reminderTimezone: string | null;
  reminderChannels: { push?: boolean; email?: boolean; weekly?: boolean } | null;
  lastNotifiedDate: string | null;
  createdAt: Date;
}

export interface EntryRow {
  userId: string;
  date: string;
  mood: number;
  prompt: string;
  promptResponse: string;
  note: string | null;
  factors: string[];
  createdAt: Date;
}

export interface SubscriptionRow {
  userId: string;
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  createdAt: Date;
}

export interface ExistingKeys {
  userIds: ReadonlySet<string>;
  /** `${userId}|${date}` for every entry already in Postgres. */
  entryKeys: ReadonlySet<string>;
  subscriptionUserIds: ReadonlySet<string>;
}

export interface Rejected {
  index: number;
  reason: string;
}

export interface TablePlan<Row> {
  /** Rows that will be inserted. */
  insert: Row[];
  /** Documents that cannot be migrated as they are. */
  invalid: Rejected[];
  /** Keys that appear more than once in Mongo; only the newest copy is kept. */
  duplicateKeys: string[];
  /** Documents dropped because a newer copy of the same key was kept. */
  droppedDuplicates: number;
  /** Keys that already exist in Postgres. Inserting them would be skipped. */
  conflictKeys: string[];
}

export interface MigrationPlan {
  users: TablePlan<UserRow>;
  entries: TablePlan<EntryRow>;
  subscriptions: TablePlan<SubscriptionRow>;
  /** Entries whose user has no Mongo user document (normal: Kiv creates users lazily). */
  entriesWithoutUserDoc: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function toDate(value: unknown, fallback: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

function toChannels(value: unknown): UserRow["reminderChannels"] {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const out: { push?: boolean; email?: boolean; weekly?: boolean } = {};
  if (typeof v.push === "boolean") out.push = v.push;
  if (typeof v.email === "boolean") out.email = v.email;
  if (typeof v.weekly === "boolean") out.weekly = v.weekly;
  return Object.keys(out).length > 0 ? out : null;
}

function toSubscription(value: unknown): SubscriptionRow["subscription"] | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const keys = v.keys as Record<string, unknown> | undefined;
  const endpoint = nonEmptyString(v.endpoint);
  const p256dh = nonEmptyString(keys?.p256dh);
  const auth = nonEmptyString(keys?.auth);
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/**
 * Keeps the newest row per key (by createdAt, later documents winning ties),
 * reporting which keys were duplicated and how many copies were dropped.
 */
function dedupeNewest<Row extends { createdAt: Date }>(
  rows: { row: Row; key: string }[],
): { kept: Row[]; duplicateKeys: string[]; dropped: number } {
  const byKey = new Map<string, Row>();
  const counts = new Map<string, number>();
  for (const { row, key } of rows) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const current = byKey.get(key);
    if (!current || row.createdAt.getTime() >= current.createdAt.getTime()) byKey.set(key, row);
  }
  const duplicateKeys = [...counts].filter(([, n]) => n > 1).map(([key]) => key);
  const dropped = [...counts.values()].reduce((sum, n) => sum + (n - 1), 0);
  return { kept: [...byKey.values()], duplicateKeys, dropped };
}

function splitConflicts<Row>(
  rows: Row[],
  keyOf: (row: Row) => string,
  existing: ReadonlySet<string>,
): { insert: Row[]; conflictKeys: string[] } {
  const insert: Row[] = [];
  const conflictKeys: string[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    if (existing.has(key)) conflictKeys.push(key);
    else insert.push(row);
  }
  return { insert, conflictKeys };
}

export function planUsers(docs: MongoUserDoc[], existing: ExistingKeys, now: Date): TablePlan<UserRow> {
  const invalid: Rejected[] = [];
  const candidates: { row: UserRow; key: string }[] = [];

  docs.forEach((doc, index) => {
    const userId = nonEmptyString(doc.userId);
    const name = typeof doc.name === "string" ? doc.name : null;
    const email = nonEmptyString(doc.email);
    if (!userId) return invalid.push({ index, reason: "missing userId" });
    if (name === null) return invalid.push({ index, reason: `user ${userId}: missing name` });
    if (!email) return invalid.push({ index, reason: `user ${userId}: missing email` });
    candidates.push({
      key: userId,
      row: {
        userId,
        name,
        email,
        reminderTime: optionalString(doc.reminderTime),
        reminderTimezone: optionalString(doc.reminderTimezone),
        reminderChannels: toChannels(doc.reminderChannels),
        lastNotifiedDate: optionalString(doc.lastNotifiedDate),
        createdAt: toDate(doc.createdAt, now),
      },
    });
  });

  const { kept, duplicateKeys, dropped } = dedupeNewest(candidates);
  const { insert, conflictKeys } = splitConflicts(kept, (r) => r.userId, existing.userIds);
  return { insert, invalid, duplicateKeys, droppedDuplicates: dropped, conflictKeys };
}

export function planEntries(docs: MongoEntryDoc[], existing: ExistingKeys, now: Date): TablePlan<EntryRow> {
  const invalid: Rejected[] = [];
  const candidates: { row: EntryRow; key: string }[] = [];

  docs.forEach((doc, index) => {
    const userId = nonEmptyString(doc.userId);
    const date = typeof doc.date === "string" ? doc.date : null;
    const mood = typeof doc.mood === "number" ? doc.mood : Number.NaN;
    if (!userId) return invalid.push({ index, reason: "missing userId" });
    if (!date || !isCalendarDate(date)) return invalid.push({ index, reason: `entry for ${userId}: bad date` });
    if (!Number.isInteger(mood) || mood < 1 || mood > 5) {
      return invalid.push({ index, reason: `entry ${userId}|${date}: mood is not 1-5` });
    }
    const factors = Array.isArray(doc.factors) ? doc.factors.filter((f): f is string => typeof f === "string") : [];
    candidates.push({
      key: `${userId}|${date}`,
      row: {
        userId,
        date,
        mood,
        prompt: typeof doc.prompt === "string" ? doc.prompt : "",
        promptResponse: typeof doc.promptResponse === "string" ? doc.promptResponse : "",
        note: optionalString(doc.note),
        factors,
        createdAt: toDate(doc.createdAt, now),
      },
    });
  });

  const { kept, duplicateKeys, dropped } = dedupeNewest(candidates);
  const { insert, conflictKeys } = splitConflicts(kept, (r) => `${r.userId}|${r.date}`, existing.entryKeys);
  return { insert, invalid, duplicateKeys, droppedDuplicates: dropped, conflictKeys };
}

/**
 * Mongo allowed one subscription per user and device; Postgres allows one per
 * user (unique user_id). The newest subscription per user is kept, and the
 * older devices are reported as dropped duplicates: those devices stop
 * getting push reminders until they subscribe again from Settings.
 */
export function planSubscriptions(
  docs: MongoSubscriptionDoc[],
  existing: ExistingKeys,
  now: Date,
): TablePlan<SubscriptionRow> {
  const invalid: Rejected[] = [];
  const candidates: { row: SubscriptionRow; key: string }[] = [];

  docs.forEach((doc, index) => {
    const userId = nonEmptyString(doc.userId);
    const subscription = toSubscription(doc.subscription);
    if (!userId) return invalid.push({ index, reason: "missing userId" });
    if (!subscription) return invalid.push({ index, reason: `subscription for ${userId}: missing endpoint or keys` });
    candidates.push({ key: userId, row: { userId, subscription, createdAt: toDate(doc.createdAt, now) } });
  });

  const { kept, duplicateKeys, dropped } = dedupeNewest(candidates);
  const { insert, conflictKeys } = splitConflicts(kept, (r) => r.userId, existing.subscriptionUserIds);
  return { insert, invalid, duplicateKeys, droppedDuplicates: dropped, conflictKeys };
}

export function buildPlan(
  input: { users: MongoUserDoc[]; entries: MongoEntryDoc[]; subscriptions: MongoSubscriptionDoc[] },
  existing: ExistingKeys,
  now: Date = new Date(),
): MigrationPlan {
  const users = planUsers(input.users, existing, now);
  const entries = planEntries(input.entries, existing, now);
  const subscriptions = planSubscriptions(input.subscriptions, existing, now);

  const knownUsers = new Set<string>([...existing.userIds, ...users.insert.map((u) => u.userId)]);
  const entriesWithoutUserDoc = entries.insert.filter((e) => !knownUsers.has(e.userId)).length;

  return { users, entries, subscriptions, entriesWithoutUserDoc };
}

/** True when applying would silently skip data that already exists in Postgres. */
export function hasConflicts(plan: MigrationPlan): boolean {
  return (
    plan.users.conflictKeys.length > 0 ||
    plan.entries.conflictKeys.length > 0 ||
    plan.subscriptions.conflictKeys.length > 0
  );
}

/** A plain-text report with counts and keys only: no notes, prompts or emails. */
export function formatPlan(plan: MigrationPlan, sample = 10): string {
  const lines: string[] = [];
  const section = (name: string, t: TablePlan<unknown>) => {
    lines.push(`${name}: ${t.insert.length} to insert`);
    if (t.invalid.length) {
      lines.push(`  ${t.invalid.length} invalid (not migrated):`);
      for (const r of t.invalid.slice(0, sample)) lines.push(`    #${r.index} ${r.reason}`);
    }
    if (t.duplicateKeys.length) {
      lines.push(`  ${t.duplicateKeys.length} keys duplicated in Mongo; newest kept, ${t.droppedDuplicates} older copies dropped:`);
      for (const k of t.duplicateKeys.slice(0, sample)) lines.push(`    ${k}`);
    }
    if (t.conflictKeys.length) {
      lines.push(`  ${t.conflictKeys.length} already exist in Postgres (collision):`);
      for (const k of t.conflictKeys.slice(0, sample)) lines.push(`    ${k}`);
    }
  };
  section("users", plan.users);
  section("entries", plan.entries);
  section("subscriptions", plan.subscriptions);
  if (plan.entriesWithoutUserDoc) {
    lines.push(`note: ${plan.entriesWithoutUserDoc} entries belong to users with no user document (expected; created on next visit)`);
  }
  return lines.join("\n");
}

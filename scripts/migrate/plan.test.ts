import { describe, expect, it } from "vitest";
import { buildPlan, formatPlan, hasConflicts, isCalendarDate, type ExistingKeys } from "./plan";

const NOW = new Date("2026-12-23T12:00:00Z");
const none: ExistingKeys = { userIds: new Set(), entryKeys: new Set(), subscriptionUserIds: new Set() };

const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: "p", auth: "a" } });

describe("isCalendarDate", () => {
  it.each(["2026-12-23", "2024-02-29", "2026-01-01"])("accepts %s", (d) => {
    expect(isCalendarDate(d)).toBe(true);
  });
  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "26-12-23", "2026-12-23T00:00:00Z", ""])(
    "rejects %s",
    (d) => {
      expect(isCalendarDate(d)).toBe(false);
    },
  );
});

describe("buildPlan", () => {
  it("maps clean documents to rows", () => {
    const plan = buildPlan(
      {
        users: [
          {
            userId: "u1",
            name: "Ada",
            email: "ada@example.com",
            reminderChannels: { push: true, email: false, junk: 1 },
            createdAt: new Date("2026-05-01T00:00:00Z"),
          },
        ],
        entries: [
          { userId: "u1", date: "2026-05-02", mood: 4, note: "", factors: ["Work", 3, "Sleep"] },
        ],
        subscriptions: [{ userId: "u1", subscription: sub("https://push/1") }],
      },
      none,
      NOW,
    );

    expect(plan.users.insert).toEqual([
      {
        userId: "u1",
        name: "Ada",
        email: "ada@example.com",
        reminderTime: null,
        reminderTimezone: null,
        reminderChannels: { push: true, email: false },
        lastNotifiedDate: null,
        createdAt: new Date("2026-05-01T00:00:00Z"),
      },
    ]);
    expect(plan.entries.insert[0]).toMatchObject({
      userId: "u1",
      date: "2026-05-02",
      mood: 4,
      prompt: "",
      promptResponse: "",
      note: null,
      factors: ["Work", "Sleep"],
      createdAt: NOW,
    });
    expect(plan.subscriptions.insert).toHaveLength(1);
    expect(hasConflicts(plan)).toBe(false);
  });

  it("reports invalid documents instead of inserting them", () => {
    const plan = buildPlan(
      {
        users: [{ name: "No id", email: "x@example.com" }, { userId: "u2", name: "No email" }],
        entries: [
          { userId: "u1", date: "2026-02-30", mood: 3 },
          { userId: "u1", date: "2026-03-01", mood: 7 },
          { date: "2026-03-01", mood: 3 },
        ],
        subscriptions: [{ userId: "u1", subscription: { endpoint: "https://push/1" } }],
      },
      none,
      NOW,
    );
    expect(plan.users.insert).toHaveLength(0);
    expect(plan.users.invalid.map((r) => r.reason)).toEqual(["missing userId", "user u2: missing email"]);
    expect(plan.entries.insert).toHaveLength(0);
    expect(plan.entries.invalid).toHaveLength(3);
    expect(plan.subscriptions.invalid).toHaveLength(1);
  });

  it("keeps the newest copy of duplicated keys and counts the rest", () => {
    const plan = buildPlan(
      {
        users: [],
        entries: [
          { userId: "u1", date: "2026-05-02", mood: 2, createdAt: new Date("2026-05-02T08:00:00Z") },
          { userId: "u1", date: "2026-05-02", mood: 5, createdAt: new Date("2026-05-02T20:00:00Z") },
        ],
        subscriptions: [
          { userId: "u1", subscription: sub("https://push/phone"), createdAt: new Date("2026-05-01") },
          { userId: "u1", subscription: sub("https://push/laptop"), createdAt: new Date("2026-06-01") },
          { userId: "u1", subscription: sub("https://push/tablet"), createdAt: new Date("2026-04-01") },
        ],
      },
      none,
      NOW,
    );
    expect(plan.entries.insert).toHaveLength(1);
    expect(plan.entries.insert[0].mood).toBe(5);
    expect(plan.entries.duplicateKeys).toEqual(["u1|2026-05-02"]);
    expect(plan.entries.droppedDuplicates).toBe(1);

    // Postgres allows one subscription per user: the newest device wins.
    expect(plan.subscriptions.insert).toHaveLength(1);
    expect(plan.subscriptions.insert[0].subscription.endpoint).toBe("https://push/laptop");
    expect(plan.subscriptions.droppedDuplicates).toBe(2);
  });

  it("detects collisions with rows already in Postgres", () => {
    const existing: ExistingKeys = {
      userIds: new Set(["u1"]),
      entryKeys: new Set(["u1|2026-05-02"]),
      subscriptionUserIds: new Set(["u1"]),
    };
    const plan = buildPlan(
      {
        users: [
          { userId: "u1", name: "Ada", email: "ada@example.com" },
          { userId: "u2", name: "Bo", email: "bo@example.com" },
        ],
        entries: [
          { userId: "u1", date: "2026-05-02", mood: 3 },
          { userId: "u1", date: "2026-05-03", mood: 3 },
        ],
        subscriptions: [{ userId: "u1", subscription: sub("https://push/1") }],
      },
      existing,
      NOW,
    );
    expect(hasConflicts(plan)).toBe(true);
    expect(plan.users.conflictKeys).toEqual(["u1"]);
    expect(plan.users.insert.map((u) => u.userId)).toEqual(["u2"]);
    expect(plan.entries.conflictKeys).toEqual(["u1|2026-05-02"]);
    expect(plan.entries.insert.map((e) => e.date)).toEqual(["2026-05-03"]);
    expect(plan.subscriptions.conflictKeys).toEqual(["u1"]);
  });

  it("counts entries whose user has no user document", () => {
    const plan = buildPlan(
      { users: [], entries: [{ userId: "ghost", date: "2026-05-02", mood: 3 }], subscriptions: [] },
      none,
      NOW,
    );
    expect(plan.entriesWithoutUserDoc).toBe(1);
  });

  it("formats a report without journal text or email addresses", () => {
    const plan = buildPlan(
      {
        users: [{ userId: "u1", name: "Ada", email: "ada@example.com" }],
        entries: [{ userId: "u1", date: "2026-05-02", mood: 3, note: "private note", promptResponse: "secret" }],
        subscriptions: [],
      },
      { ...none, entryKeys: new Set(["u1|2026-05-02"]) },
      NOW,
    );
    const report = formatPlan(plan);
    expect(report).toContain("users: 1 to insert");
    expect(report).toContain("1 already exist in Postgres (collision)");
    expect(report).not.toContain("private note");
    expect(report).not.toContain("secret");
    expect(report).not.toContain("ada@example.com");
  });
});

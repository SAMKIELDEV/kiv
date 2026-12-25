import { describe, expect, it } from "vitest";
import { isCalendarDate, localTodayString, resolveEntryDate } from "./local-date";

// 2026-12-25T23:30Z is already 2026-12-26 in Lagos (UTC+1) and still
// 2026-12-25 in New York (UTC-5).
const now = new Date("2026-12-25T23:30:00Z");

describe("resolveEntryDate", () => {
  it("accepts the local date in the client's timezone", () => {
    expect(resolveEntryDate("2026-12-26", "Africa/Lagos", now)).toBe("2026-12-26");
    expect(resolveEntryDate("2026-12-25", "America/New_York", now)).toBe("2026-12-25");
  });
  it("accepts one day either side for a check-in across midnight", () => {
    expect(resolveEntryDate("2026-12-25", "Africa/Lagos", now)).toBe("2026-12-25");
  });
  it("rejects far-off and malformed dates", () => {
    expect(resolveEntryDate("2026-12-20", "Africa/Lagos", now)).toBeNull();
    expect(resolveEntryDate("2027-01-01", "Africa/Lagos", now)).toBeNull();
    expect(resolveEntryDate("2026-02-30", "Africa/Lagos", now)).toBeNull();
    expect(resolveEntryDate("tomorrow", "Africa/Lagos", now)).toBeNull();
  });
  it("falls back to UTC today when no date is sent", () => {
    expect(resolveEntryDate(undefined, undefined, now)).toBe("2026-12-25");
  });
  it("ignores a bogus timezone and checks against UTC", () => {
    expect(resolveEntryDate("2026-12-26", "Not/AZone", now)).toBe("2026-12-26");
    expect(resolveEntryDate("2026-12-20", "Not/AZone", now)).toBeNull();
  });
});

describe("localTodayString / isCalendarDate", () => {
  it("formats the local day", () => {
    expect(localTodayString(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
  it("validates real calendar dates", () => {
    expect(isCalendarDate("2026-02-29")).toBe(false);
    expect(isCalendarDate("2024-02-29")).toBe(true);
  });
});

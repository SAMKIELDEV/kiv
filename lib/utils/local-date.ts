/**
 * Entry dating (kiv-d-13): "today" is the user's local calendar day, not UTC.
 * The client sends its local date and IANA timezone; the server only accepts
 * a date that matches that timezone now, or is within one day of UTC today
 * (covers a check-in started just before local midnight).
 */
import { getLocalNowInTZ, isValidTimezone } from "./time";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function utcDateString(now: Date): string {
  return now.toISOString().split("T")[0];
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

/** Returns the accepted entry date, or null when the client's date is not believable. */
export function resolveEntryDate(
  clientDate: unknown,
  clientTimezone: unknown,
  now: Date = new Date(),
): string | null {
  if (clientDate === undefined || clientDate === null) {
    // Older clients sent no date: keep the previous UTC behaviour for them.
    return utcDateString(now);
  }
  if (!isCalendarDate(clientDate)) return null;
  if (typeof clientTimezone === "string" && isValidTimezone(clientTimezone)) {
    const localToday = getLocalNowInTZ(clientTimezone, now).date;
    if (Math.abs(dayDiff(clientDate, localToday)) <= 1) return clientDate;
    return null;
  }
  if (Math.abs(dayDiff(clientDate, utcDateString(now))) <= 1) return clientDate;
  return null;
}

/** The viewer's local calendar day as YYYY-MM-DD (client-side use). */
export function localTodayString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

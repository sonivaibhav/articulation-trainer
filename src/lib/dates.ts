/**
 * Calendar-day helpers. A "date key" is the user's local day as YYYY-MM-DD.
 * Streaks follow the calendar where the user is, not UTC.
 */

export function dateKeyOf(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Parses a date key as local noon, which keeps day arithmetic clear of daylight-saving shifts. */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(key: string, days: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return dateKeyOf(date);
}

/** Whole days from `from` to `to`. Positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  const ms = parseDateKey(to).getTime() - parseDateKey(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** A length of time in words: "45 seconds", "1 minute", "90 seconds", "2 minutes". */
export function spokenDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  if (sec >= 60 && sec % 60 === 0) {
    const minutes = sec / 60;
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${sec} ${sec === 1 ? "second" : "seconds"}`;
}

/** "Today", "Yesterday", or a short date such as "Tue, Dec 22". */
export function friendlyDate(key: string, todayKey: string = dateKeyOf()): string {
  const diff = daysBetween(key, todayKey);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const date = parseDateKey(key);
  const sameYear = key.slice(0, 4) === todayKey.slice(0, 4);
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function weekdayInitial(key: string): string {
  return parseDateKey(key).toLocaleDateString(undefined, { weekday: "narrow" });
}

export function greeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return "Late session";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

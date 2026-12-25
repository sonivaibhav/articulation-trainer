import { addDays, daysBetween } from "./dates";

export interface StreakInfo {
  /** Consecutive days ending today, or ending yesterday when today is still open. */
  current: number;
  longest: number;
  doneToday: boolean;
  /** True when yesterday was practised and today is not yet: the streak is alive but needs today. */
  atRisk: boolean;
  totalDays: number;
}

/**
 * Works out streaks from the days on which a session was completed.
 * A streak survives until the end of the day after the last practice.
 */
export function computeStreak(completedDateKeys: Iterable<string>, todayKey: string): StreakInfo {
  const days = new Set(completedDateKeys);
  const doneToday = days.has(todayKey);

  let current = 0;
  let cursor = doneToday ? todayKey : addDays(todayKey, -1);
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of sorted) {
    run = previous !== null && daysBetween(previous, key) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    previous = key;
  }

  return {
    current,
    longest: Math.max(longest, current),
    doneToday,
    atRisk: !doneToday && current > 0,
    totalDays: days.size,
  };
}

export interface DayCell {
  dateKey: string;
  done: boolean;
  isToday: boolean;
}

/** The last `count` days ending today, oldest first. */
export function recentDays(completedDateKeys: Iterable<string>, todayKey: string, count = 7): DayCell[] {
  const days = new Set(completedDateKeys);
  const cells: DayCell[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dateKey = addDays(todayKey, -i);
    cells.push({ dateKey, done: days.has(dateKey), isToday: i === 0 });
  }
  return cells;
}

const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

/** The milestone reached exactly at this streak length, if any. */
export function milestoneReached(streak: number): number | null {
  return MILESTONES.includes(streak) ? streak : null;
}

/** The next milestone above the current streak. */
export function nextMilestone(streak: number): number {
  return MILESTONES.find((m) => m > streak) ?? streak + 100;
}

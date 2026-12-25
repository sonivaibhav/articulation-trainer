import { describe, expect, it } from "vitest";
import { addDays, dateKeyOf, daysBetween, formatClock, friendlyDate } from "@/lib/dates";
import { computeStreak, milestoneReached, nextMilestone, recentDays } from "@/lib/streaks";

describe("dates", () => {
  it("formats local days and does day arithmetic across months, years and clock changes", () => {
    expect(dateKeyOf(new Date(2026, 11, 25, 23, 59))).toBe("2026-12-25");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
    expect(daysBetween("2026-12-20", "2026-12-25")).toBe(5);
    expect(daysBetween("2026-12-25", "2026-12-20")).toBe(-5);
  });

  it("formats clocks and friendly dates", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(59.2)).toBe("1:00");
    expect(formatClock(125)).toBe("2:05");
    expect(friendlyDate("2026-12-25", "2026-12-25")).toBe("Today");
    expect(friendlyDate("2026-12-24", "2026-12-25")).toBe("Yesterday");
  });
});

describe("computeStreak", () => {
  const today = "2026-12-25";

  it("is zero with no practice", () => {
    expect(computeStreak([], today)).toEqual({
      current: 0,
      longest: 0,
      doneToday: false,
      atRisk: false,
      totalDays: 0,
    });
  });

  it("counts consecutive days ending today", () => {
    const s = computeStreak(["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-25"], today);
    expect(s.current).toBe(3);
    expect(s.doneToday).toBe(true);
    expect(s.atRisk).toBe(false);
    expect(s.totalDays).toBe(3);
  });

  it("keeps the streak alive until the end of the next day", () => {
    const s = computeStreak(["2026-12-22", "2026-12-23", "2026-12-24"], today);
    expect(s.current).toBe(3);
    expect(s.doneToday).toBe(false);
    expect(s.atRisk).toBe(true);
  });

  it("resets after a missed day but remembers the longest run", () => {
    const s = computeStreak(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-22", "2026-12-25"], today);
    expect(s.current).toBe(1);
    expect(s.longest).toBe(4);
  });

  it("counts runs across a year boundary", () => {
    expect(computeStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01").current).toBe(3);
  });
});

describe("recent days and milestones", () => {
  it("lists the last seven days, oldest first", () => {
    const cells = recentDays(["2026-12-25", "2026-12-22"], "2026-12-25");
    expect(cells).toHaveLength(7);
    expect(cells[0].dateKey).toBe("2026-12-19");
    expect(cells[6]).toEqual({ dateKey: "2026-12-25", done: true, isToday: true });
    expect(cells.filter((c) => c.done).map((c) => c.dateKey)).toEqual(["2026-12-22", "2026-12-25"]);
  });

  it("knows the milestones", () => {
    expect(milestoneReached(7)).toBe(7);
    expect(milestoneReached(8)).toBeNull();
    expect(nextMilestone(0)).toBe(3);
    expect(nextMilestone(7)).toBe(14);
    expect(nextMilestone(400)).toBe(500);
  });
});

import { describe, expect, it } from "vitest";
import { MIN_SESSIONS_TO_COMPARE, formatMetric, mean, summarizeMetric, toPoints, type ProgressPoint } from "@/lib/progress";
import { SCENARIOS, buildPlan } from "@/lib/scenarios";
import type { SessionRecord, SessionSummary } from "@/lib/types";

const scenario = SCENARIOS[0];

function session(day: number, summary: Partial<SessionSummary> | null, extra: Partial<SessionRecord> = {}): SessionRecord {
  const startedAt = Date.UTC(2026, 2, day, 13, 0);
  return {
    id: `s-${day}`,
    dateKey: `2026-03-${String(day).padStart(2, "0")}`,
    startedAt,
    completedAt: startedAt + 600_000,
    scenario,
    plan: buildPlan(scenario, 120),
    summary:
      summary === null
        ? null
        : {
            overall: 60,
            wpm: 150,
            fillersPerMin: 3,
            firstScore: 55,
            bestScore: 65,
            takesDone: 3,
            deliveryOnly: false,
            ...summary,
          },
    focusForNext: null,
    ...extra,
  };
}

/** Points with the given scores, one a day. */
function scored(...scores: (number | null)[]): ProgressPoint[] {
  return toPoints(scores.map((overall, i) => session(i + 1, { overall })));
}

describe("toPoints", () => {
  it("lists completed sessions oldest first, whatever order they are stored in", () => {
    const points = toPoints([session(3, { overall: 70 }), session(1, { overall: 50 }), session(2, { overall: 60 })]);
    expect(points.map((p) => p.dateKey)).toEqual(["2026-03-01", "2026-03-02", "2026-03-03"]);
    expect(points.map((p) => p.score)).toEqual([50, 60, 70]);
  });

  it("carries the numbers of the session summary", () => {
    const [point] = toPoints([session(5, { overall: 72, wpm: 148, fillersPerMin: 1.4 })]);
    expect(point).toMatchObject({ sessionId: "s-5", title: scenario.title, score: 72, wpm: 148, fillers: 1.4 });
  });

  it("leaves out sessions that were not finished", () => {
    expect(toPoints([session(1, {}, { completedAt: null })])).toEqual([]);
  });

  it("leaves out sessions without a summary", () => {
    expect(toPoints([session(1, null)])).toEqual([]);
  });

  it("leaves out demo sessions, because their transcripts are sample text", () => {
    const points = toPoints([session(1, { overall: 59 }, { demo: true }), session(2, { overall: 64 })]);
    expect(points.map((p) => p.sessionId)).toEqual(["s-2"]);
  });

  it("keeps a session whose take was too short to score", () => {
    const [point] = toPoints([session(1, { overall: null, wpm: null, fillersPerMin: null })]);
    expect(point).toMatchObject({ score: null, wpm: null, fillers: null });
  });
});

describe("mean", () => {
  it("averages", () => {
    expect(mean([2, 4, 9])).toBe(5);
  });

  it("is null for nothing, not zero", () => {
    expect(mean([])).toBeNull();
  });
});

describe("summarizeMetric", () => {
  it("has nothing to say without sessions", () => {
    expect(summarizeMetric([], "score")).toEqual({ current: null, count: 0, change: null, previousCount: 0, trend: [] });
  });

  it("reports a single session without a comparison", () => {
    const summary = summarizeMetric(scored(64), "score");
    expect(summary).toMatchObject({ current: 64, count: 1, change: null, previousCount: 0 });
  });

  it("averages the latest window", () => {
    const summary = summarizeMetric(scored(10, 20, 30, 40, 50, 60, 70, 80, 90), "score", 3);
    expect(summary.current).toBe(80);
    expect(summary.count).toBe(3);
  });

  it("compares with the window before it", () => {
    const summary = summarizeMetric(scored(10, 20, 30, 40, 50, 60, 70, 80, 90), "score", 3);
    // Latest three average 80, the three before them average 50.
    expect(summary.change).toBe(30);
    expect(summary.previousCount).toBe(3);
  });

  it("does not compare against too few earlier sessions", () => {
    const tooFew = MIN_SESSIONS_TO_COMPARE - 1;
    const summary = summarizeMetric(scored(...Array(tooFew).fill(40), 70, 70, 70), "score", 3);
    expect(summary.previousCount).toBe(tooFew);
    expect(summary.change).toBeNull();
  });

  it("compares against a shorter earlier window once it is long enough", () => {
    const summary = summarizeMetric(scored(...Array(MIN_SESSIONS_TO_COMPARE).fill(40), 70, 70, 70, 70, 70), "score", 5);
    expect(summary.previousCount).toBe(MIN_SESSIONS_TO_COMPARE);
    expect(summary.change).toBe(30);
  });

  it("skips sessions that have no value for the metric", () => {
    const summary = summarizeMetric(scored(50, null, 70, null), "score", 7);
    expect(summary.count).toBe(2);
    expect(summary.current).toBe(60);
    expect(summary.trend).toEqual([50, 70]);
  });

  it("reads each metric from its own field", () => {
    const points = toPoints([
      session(1, { overall: 50, wpm: 170, fillersPerMin: 6 }),
      session(2, { overall: 70, wpm: 150, fillersPerMin: 2 }),
    ]);
    expect(summarizeMetric(points, "wpm").current).toBe(160);
    expect(summarizeMetric(points, "fillers").current).toBe(4);
  });

  it("keeps at most the last twelve values for the small trend line", () => {
    const summary = summarizeMetric(scored(...Array.from({ length: 20 }, (_, i) => i + 1)), "score");
    expect(summary.trend).toHaveLength(12);
    expect(summary.trend[0]).toBe(9);
    expect(summary.trend[11]).toBe(20);
  });
});

describe("formatMetric", () => {
  it("shows scores and pace as whole numbers", () => {
    expect(formatMetric("score", 71.6)).toBe("72");
    expect(formatMetric("wpm", 148.2)).toBe("148");
  });

  it("shows filler words with one decimal, also when it is zero", () => {
    expect(formatMetric("fillers", 2)).toBe("2.0");
    expect(formatMetric("fillers", 0.34)).toBe("0.3");
  });
});

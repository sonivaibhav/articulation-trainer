import type { SessionRecord } from "./types";

/**
 * Turns stored sessions into the numbers behind the home tiles and the
 * progress chart. Sessions from demo mode are left out, because their
 * transcripts are sample text and say nothing about the speaker.
 */

export type Metric = "score" | "wpm" | "fillers";

export interface ProgressPoint {
  sessionId: string;
  dateKey: string;
  startedAt: number;
  title: string;
  score: number | null;
  wpm: number | null;
  fillers: number | null;
}

export const METRIC_INFO: Record<
  Metric,
  { label: string; unit: string; scale: string; goodWhenUp: boolean | null; digits: number }
> = {
  score: { label: "Score", unit: "out of 100", scale: "Out of 100", goodWhenUp: true, digits: 0 },
  // Pace has a target band, so neither direction is better by itself.
  wpm: { label: "Pace", unit: "words a minute", scale: "Words a minute", goodWhenUp: null, digits: 0 },
  fillers: { label: "Fillers", unit: "a minute", scale: "Filler words a minute", goodWhenUp: false, digits: 1 },
};

/** Completed, non-demo sessions as chart points, oldest first. */
export function toPoints(sessions: SessionRecord[]): ProgressPoint[] {
  return sessions
    .filter((s) => s.completedAt !== null && s.summary !== null && !s.demo)
    .map((s) => ({
      sessionId: s.id,
      dateKey: s.dateKey,
      startedAt: s.startedAt,
      title: s.scenario.title,
      score: s.summary!.overall,
      wpm: s.summary!.wpm,
      fillers: s.summary!.fillersPerMin,
    }))
    .sort((a, b) => a.startedAt - b.startedAt);
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export interface MetricSummary {
  /** Mean over the latest window. Null when no session has this number. */
  current: number | null;
  /** How many sessions the mean covers. */
  count: number;
  /** Change against the window before it. Null until that window has enough sessions to be fair. */
  change: number | null;
  /** How many sessions the earlier window covers. */
  previousCount: number;
  /** Up to the last twelve values, oldest first. */
  trend: number[];
}

/** The fewest sessions an earlier window needs before a change against it is shown. */
export const MIN_SESSIONS_TO_COMPARE = 3;

/**
 * Summarises one metric over the latest `size` sessions that have it, and
 * compares it with the `size` sessions before those.
 */
export function summarizeMetric(points: ProgressPoint[], metric: Metric, size = 7): MetricSummary {
  const values = points.map((p) => p[metric]).filter((v): v is number => typeof v === "number");
  const latest = values.slice(-size);
  const earlier = values.slice(-size * 2, -size);
  const current = mean(latest);
  const previous = earlier.length >= MIN_SESSIONS_TO_COMPARE ? mean(earlier) : null;
  return {
    current,
    count: latest.length,
    change: current !== null && previous !== null ? current - previous : null,
    previousCount: earlier.length,
    trend: values.slice(-12),
  };
}

/** Rounds a metric for display. */
export function formatMetric(metric: Metric, value: number): string {
  return value.toFixed(METRIC_INFO[metric].digits);
}

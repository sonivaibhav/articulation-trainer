import type { CoachScores, DeliveryMetrics, SessionSummary, TakeRecord, TakeScore } from "../types";
import { PACE } from "./delivery";

/**
 * Scoring.
 *
 * Delivery (pace and fillers) is measured, so it is scored by formula. The
 * message (structure, clarity, concision, presence) is judged by the coach on
 * a 1 to 5 scale. The overall score is 75% message and 25% delivery: saying
 * the right thing in the right order matters more than a few stray "ums".
 */

const WEIGHTS = { structure: 0.3, clarity: 0.25, concision: 0.25, presence: 0.2 } as const;
const MESSAGE_SHARE = 0.75;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 1 inside the ideal band, falling off linearly to a floor of 0.2. */
export function paceScore(wpm: number | null): number | null {
  if (wpm === null) return null;
  const distance = Math.max(0, PACE.idealMin - wpm, wpm - PACE.idealMax);
  return clamp(1 - distance / 60, 0.2, 1);
}

/** 1 at one filler a minute or fewer, falling to 0 at eight a minute. */
export function fillerScore(fillersPerMin: number | null): number | null {
  if (fillersPerMin === null) return null;
  return clamp(1 - (fillersPerMin - 1) / 7, 0, 1);
}

export function deliveryScore(delivery: DeliveryMetrics): number | null {
  const pace = paceScore(delivery.wpm);
  const filler = fillerScore(delivery.fillersPerMin);
  if (pace === null || filler === null) return null;
  return (pace + filler) / 2;
}

export function messageScore(scores: CoachScores): number {
  const unit = (value: number) => (clamp(value, 1, 5) - 1) / 4;
  return (
    unit(scores.structure) * WEIGHTS.structure +
    unit(scores.clarity) * WEIGHTS.clarity +
    unit(scores.concision) * WEIGHTS.concision +
    unit(scores.presence) * WEIGHTS.presence
  );
}

/** Returns null when the take is too short to score at all. */
export function scoreTake(delivery: DeliveryMetrics, scores: CoachScores | null): TakeScore | null {
  const d = deliveryScore(delivery);
  if (d === null) return null;
  if (!scores) {
    const value = Math.round(d * 100);
    return { overall: value, delivery: value, message: null, deliveryOnly: true };
  }
  const m = messageScore(scores);
  return {
    overall: Math.round((m * MESSAGE_SHARE + d * (1 - MESSAGE_SHARE)) * 100),
    delivery: Math.round(d * 100),
    message: Math.round(m * 100),
    deliveryOnly: false,
  };
}

export type ScoreTier = "excellent" | "strong" | "solid" | "developing";

export function scoreTier(overall: number): ScoreTier {
  if (overall >= 85) return "excellent";
  if (overall >= 70) return "strong";
  if (overall >= 55) return "solid";
  return "developing";
}

export const TIER_LABEL: Record<ScoreTier, string> = {
  excellent: "Excellent",
  strong: "Strong",
  solid: "Solid",
  developing: "Keep going",
};

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Rolls the takes of one session up into the numbers shown in lists and trends. */
export function summarizeSession(takes: TakeRecord[]): SessionSummary {
  const ordered = [...takes].sort((a, b) => a.roundIndex - b.roundIndex);
  const scored = ordered.filter((t) => t.score);
  const overalls = scored.map((t) => t.score!.overall);
  const wpms = ordered.map((t) => t.delivery?.wpm).filter((v): v is number => typeof v === "number");
  const fillers = ordered
    .map((t) => t.delivery?.fillersPerMin)
    .filter((v): v is number => typeof v === "number");

  const overall = average(overalls);
  const wpm = average(wpms);
  const fillersPerMin = average(fillers);

  return {
    overall: overall === null ? null : Math.round(overall),
    wpm: wpm === null ? null : Math.round(wpm),
    fillersPerMin: fillersPerMin === null ? null : Math.round(fillersPerMin * 10) / 10,
    firstScore: overalls.length ? overalls[0] : null,
    bestScore: overalls.length ? Math.max(...overalls) : null,
    takesDone: ordered.filter((t) => t.status === "done").length,
    deliveryOnly: scored.length > 0 && scored.every((t) => t.score!.deliveryOnly),
  };
}

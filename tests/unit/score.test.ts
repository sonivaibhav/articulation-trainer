import { describe, expect, it } from "vitest";
import { analyzeDelivery } from "@/lib/analysis/delivery";
import {
  fillerScore,
  messageScore,
  paceScore,
  scoreTake,
  scoreTier,
  summarizeSession,
} from "@/lib/analysis/score";
import type { DeliveryMetrics, TakeRecord } from "@/lib/types";
import { transcriptFrom } from "./helpers";

const base: DeliveryMetrics = analyzeDelivery(
  transcriptFrom(
    "The bottom line is we need two more weeks. Testing found three payment bugs. " +
      "Engineering can fix them by the ninth. I need your approval today.",
    150,
  ),
).delivery;

describe("delivery scoring", () => {
  it("gives full marks inside the ideal pace band and tapers outside it", () => {
    expect(paceScore(140)).toBe(1);
    expect(paceScore(160)).toBe(1);
    expect(paceScore(175)).toBeCloseTo(0.75);
    expect(paceScore(110)).toBeCloseTo(0.5);
    expect(paceScore(400)).toBe(0.2);
    expect(paceScore(null)).toBeNull();
  });

  it("scores fillers per minute from 1 down to 0", () => {
    expect(fillerScore(0)).toBe(1);
    expect(fillerScore(1)).toBe(1);
    expect(fillerScore(4.5)).toBeCloseTo(0.5);
    expect(fillerScore(8)).toBe(0);
    expect(fillerScore(20)).toBe(0);
  });
});

describe("scoreTake", () => {
  it("weights the message three times as much as delivery", () => {
    const perfect = scoreTake(base, { structure: 5, clarity: 5, concision: 5, presence: 5 });
    expect(perfect).toEqual({ overall: 100, delivery: 100, message: 100, deliveryOnly: false });

    const weakMessage = scoreTake(base, { structure: 1, clarity: 1, concision: 1, presence: 1 });
    expect(weakMessage?.overall).toBe(25);
    expect(weakMessage?.message).toBe(0);
  });

  it("maps mid scores to the middle of the range", () => {
    expect(messageScore({ structure: 3, clarity: 3, concision: 3, presence: 3 })).toBeCloseTo(0.5);
    const mid = scoreTake(base, { structure: 3, clarity: 3, concision: 3, presence: 3 });
    expect(mid?.overall).toBe(63);
  });

  it("scores delivery alone when there is no coach", () => {
    const score = scoreTake(base, null);
    expect(score).toEqual({ overall: 100, delivery: 100, message: null, deliveryOnly: true });
  });

  it("returns null when the take could not be measured", () => {
    expect(scoreTake({ ...base, wpm: null, fillersPerMin: null }, null)).toBeNull();
  });

  it("clamps out-of-range coach scores", () => {
    const score = scoreTake(base, { structure: 9, clarity: 0, concision: 5, presence: 5 });
    expect(score?.message).toBe(75);
  });
});

describe("tiers and session summary", () => {
  it("names the tiers", () => {
    expect(scoreTier(90)).toBe("excellent");
    expect(scoreTier(70)).toBe("strong");
    expect(scoreTier(60)).toBe("solid");
    expect(scoreTier(20)).toBe("developing");
  });

  it("summarises the takes of a session", () => {
    const take = (roundIndex: number, overall: number | null, wpm: number | null): TakeRecord => ({
      id: `t${roundIndex}`,
      sessionId: "s",
      roundIndex,
      kind: "first",
      title: "",
      prompt: "",
      durationMs: 60_000,
      mimeType: "audio/webm",
      sizeBytes: 1,
      createdAt: roundIndex,
      status: overall === null ? "error" : "done",
      delivery: wpm === null ? undefined : { ...base, wpm, fillersPerMin: roundIndex },
      score: overall === null ? undefined : { overall, delivery: 80, message: 70, deliveryOnly: false },
      hasAudio: true,
    });
    const summary = summarizeSession([take(2, 80, 150), take(0, 60, 170), take(1, null, null)]);
    expect(summary).toEqual({
      overall: 70,
      wpm: 160,
      fillersPerMin: 1,
      firstScore: 60,
      bestScore: 80,
      takesDone: 2,
      deliveryOnly: false,
    });
  });

  it("summarises an empty session", () => {
    expect(summarizeSession([])).toEqual({
      overall: null,
      wpm: null,
      fillersPerMin: null,
      firstScore: null,
      bestScore: null,
      takesDone: 0,
      deliveryOnly: false,
    });
  });
});

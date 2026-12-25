import type { DeliveryMetrics, Marker, PaceBand, Sentence, Transcript } from "../types";
import { findMarkers, isHesitation, tally } from "./markers";
import { normalizeToken, splitSentences } from "./text";

/**
 * Pace guidance. Around 140 to 160 words a minute is the range most often
 * recommended for presentations and business speaking; conversation runs a
 * little either side of it. The outer bounds are where listeners start to
 * notice.
 */
export const PACE = {
  idealMin: 140,
  idealMax: 160,
  okMin: 130,
  okMax: 170,
  slowFloor: 115,
  fastCeiling: 185,
} as const;

/** Fillers per minute: at or under `clean` is hardly noticeable, above `heavy` it distracts. */
export const FILLERS = {
  clean: 2,
  heavy: 5,
} as const;

/** A silence this long between two words counts as a long pause. */
const LONG_PAUSE_SEC = 2;
/** Below this many words there is nothing meaningful to measure. */
export const MIN_WORDS_TO_JUDGE = 12;
const MIN_SECONDS_FOR_PACE = 8;

export function paceBand(wpm: number): PaceBand {
  if (wpm < PACE.slowFloor) return "too-slow";
  if (wpm < PACE.okMin) return "slow";
  if (wpm <= PACE.okMax) return "on-pace";
  if (wpm <= PACE.fastCeiling) return "fast";
  return "too-fast";
}

export const PACE_LABEL: Record<PaceBand, string> = {
  "too-slow": "Too slow",
  slow: "A little slow",
  "on-pace": "On pace",
  fast: "A little fast",
  "too-fast": "Too fast",
};

export type Verdict = "good" | "warn" | "bad";

/** How each pace band is flagged. Always shown together with its label, never as colour alone. */
export const PACE_TONE: Record<PaceBand, Verdict> = {
  "too-slow": "bad",
  slow: "warn",
  "on-pace": "good",
  fast: "warn",
  "too-fast": "bad",
};

export function fillerVerdict(perMin: number): { tone: Verdict; label: string } {
  if (perMin <= FILLERS.clean) return { tone: "good", label: "Clean" };
  if (perMin <= FILLERS.heavy) return { tone: "warn", label: "Noticeable" };
  return { tone: "bad", label: "Distracting" };
}

export interface DeliveryAnalysis {
  delivery: DeliveryMetrics;
  markers: Marker[];
  sentences: Sentence[];
}

/**
 * Measures how the take was delivered: pace, fillers, hedges and pauses.
 * Pure and deterministic, so it runs on the device and in tests.
 *
 * @param fallbackDurationSec Length of the recording as measured on the device,
 * used when the transcript carries no duration or no word timings.
 */
export function analyzeDelivery(transcript: Transcript, fallbackDurationSec = 0): DeliveryAnalysis {
  const words = transcript.words;
  const markers = findMarkers(words);
  const sentences = splitSentences(words);

  const norms = words.map((w) => normalizeToken(w.text));
  const wordCount = norms.filter((n) => n && !isHesitation(n)).length;

  const durationSec = round1(transcript.durationSec > 0 ? transcript.durationSec : fallbackDurationSec);

  let speakingSec = 0;
  let leadInSec = 0;
  let longPauses = 0;
  let longestPauseSec = 0;

  if (transcript.hasTimings && words.length > 0) {
    const first = words[0];
    const last = words[words.length - 1];
    speakingSec = Math.max(0, last.end - first.start);
    leadInSec = Math.max(0, first.start);
    for (let i = 1; i < words.length; i++) {
      const gap = words[i].start - words[i - 1].end;
      if (gap > longestPauseSec) longestPauseSec = gap;
      if (gap >= LONG_PAUSE_SEC) longPauses++;
    }
  } else {
    // No timings: the best available estimate is the whole recording.
    speakingSec = durationSec;
  }

  const measurable = wordCount >= MIN_WORDS_TO_JUDGE && speakingSec >= MIN_SECONDS_FOR_PACE;
  const minutes = speakingSec / 60;
  const wpm = measurable ? Math.round(wordCount / minutes) : null;

  const fillerBreakdown = tally(markers, ["hesitation", "crutch"]);
  const hedgeBreakdown = tally(markers, ["hedge"]);
  const fillerCount = sum(fillerBreakdown);
  const hedgeCount = sum(hedgeBreakdown);
  const fillersPerMin = measurable ? round1(fillerCount / minutes) : null;

  const delivery: DeliveryMetrics = {
    wordCount,
    speakingSec: round1(speakingSec),
    durationSec,
    wpm,
    paceBand: wpm === null ? null : paceBand(wpm),
    fillerCount,
    fillersPerMin,
    fillerBreakdown,
    hedgeCount,
    hedgeBreakdown,
    longPauses,
    longestPauseSec: round1(longestPauseSec),
    leadInSec: round1(leadInSec),
    sentenceCount: sentences.length,
    avgSentenceWords: sentences.length ? round1(wordCount / sentences.length) : 0,
    tooShort: wordCount < MIN_WORDS_TO_JUDGE,
  };

  return { delivery, markers, sentences };
}

function sum(record: Record<string, number>): number {
  let total = 0;
  for (const value of Object.values(record)) total += value;
  return total;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

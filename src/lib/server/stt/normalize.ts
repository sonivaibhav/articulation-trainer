import { normalizeToken } from "../../analysis/text";
import type { Transcript, Word } from "../../types";

/**
 * Pure functions that turn provider responses into the app's `Transcript`.
 * They accept `unknown` and check every field, because they sit on a network
 * boundary and are covered by tests with recorded response shapes.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function tokenize(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/** Spreads tokens evenly between two times. Used when a provider gives no word timings. */
export function spreadEvenly(tokens: string[], startSec: number, endSec: number): Word[] {
  if (tokens.length === 0) return [];
  const span = Math.max(0, endSec - startSec);
  const step = span / tokens.length;
  return tokens.map((text, i) => ({
    text,
    start: round3(startSec + i * step),
    end: round3(startSec + (i + 0.85) * step),
  }));
}

/* ------------------------------------------------------------------ */
/* Deepgram                                                            */
/* ------------------------------------------------------------------ */

/**
 * Deepgram pre-recorded response:
 * { metadata: { duration }, results: { channels: [{ alternatives: [{ transcript, words: [
 *   { word, start, end, confidence, punctuated_word } ] }] }] } }
 */
export function deepgramToTranscript(payload: unknown, model: string, fallbackDurationSec: number): Transcript {
  const root = isRecord(payload) ? payload : {};
  const metadata = isRecord(root.metadata) ? root.metadata : {};
  const results = isRecord(root.results) ? root.results : {};
  const channels = Array.isArray(results.channels) ? results.channels : [];
  const channel = isRecord(channels[0]) ? channels[0] : {};
  const alternatives = Array.isArray(channel.alternatives) ? channel.alternatives : [];
  const best = isRecord(alternatives[0]) ? alternatives[0] : {};
  const rawWords = Array.isArray(best.words) ? best.words : [];

  const words: Word[] = [];
  for (const raw of rawWords) {
    if (!isRecord(raw)) continue;
    const text = str(raw.punctuated_word) ?? str(raw.word);
    const start = num(raw.start);
    const end = num(raw.end);
    if (!text || start === null || end === null) continue;
    const confidence = num(raw.confidence);
    words.push({
      text,
      start: round3(start),
      end: round3(Math.max(start, end)),
      ...(confidence === null ? {} : { confidence: round3(confidence) }),
    });
  }

  const durationSec = num(metadata.duration) ?? fallbackDurationSec;
  const transcriptText = str(best.transcript)?.trim() ?? "";

  if (words.length === 0 && transcriptText) {
    // Should not happen, but keep the text usable if the word list is missing.
    return {
      text: transcriptText,
      words: spreadEvenly(tokenize(transcriptText), 0, durationSec),
      durationSec,
      provider: "deepgram",
      model,
      hasTimings: false,
    };
  }

  return {
    text: words.length ? words.map((w) => w.text).join(" ") : transcriptText,
    words,
    durationSec,
    provider: "deepgram",
    model,
    hasTimings: words.length > 0,
  };
}

/* ------------------------------------------------------------------ */
/* Whisper-style (OpenAI-compatible) responses                         */
/* ------------------------------------------------------------------ */

interface TimedWord {
  word: string;
  start: number;
  end: number;
}

function readTimedWords(list: unknown): TimedWord[] {
  if (!Array.isArray(list)) return [];
  const out: TimedWord[] = [];
  for (const raw of list) {
    if (!isRecord(raw)) continue;
    const word = str(raw.word)?.trim();
    const start = num(raw.start);
    const end = num(raw.end);
    if (!word || start === null || end === null) continue;
    out.push({ word, start, end: Math.max(start, end) });
  }
  return out;
}

/**
 * Whisper returns punctuated text and, separately, bare words with timings.
 * This walks both lists together and attaches timings to the punctuated
 * tokens. Tokens that cannot be matched get a time between their neighbours.
 *
 * Returns null when too few tokens line up to trust the result.
 */
export function alignWords(tokens: string[], timed: TimedWord[]): Word[] | null {
  if (tokens.length === 0 || timed.length === 0) return null;
  const LOOKAHEAD = 4;
  const starts: (number | null)[] = new Array(tokens.length).fill(null);
  const ends: (number | null)[] = new Array(tokens.length).fill(null);
  let cursor = 0;
  let matched = 0;

  for (let t = 0; t < tokens.length; t++) {
    const norm = normalizeToken(tokens[t]);
    if (!norm) continue;
    for (let k = 0; k < LOOKAHEAD && cursor + k < timed.length; k++) {
      const candidate = normalizeToken(timed[cursor + k].word);
      if (candidate === norm) {
        starts[t] = timed[cursor + k].start;
        ends[t] = timed[cursor + k].end;
        cursor += k + 1;
        matched++;
        break;
      }
    }
  }

  if (matched < Math.ceil(tokens.length * 0.6)) return null;

  // Fill the gaps between matched tokens.
  const firstTime = timed[0].start;
  const lastTime = timed[timed.length - 1].end;
  let i = 0;
  while (i < tokens.length) {
    if (starts[i] !== null) {
      i++;
      continue;
    }
    let j = i;
    while (j < tokens.length && starts[j] === null) j++;
    const before = i > 0 ? (ends[i - 1] as number) : firstTime;
    const after = j < tokens.length ? (starts[j] as number) : lastTime;
    const filled = spreadEvenly(tokens.slice(i, j), before, Math.max(before, after));
    for (let k = i; k < j; k++) {
      starts[k] = filled[k - i].start;
      ends[k] = filled[k - i].end;
    }
    i = j;
  }

  return tokens.map((text, index) => ({
    text,
    start: round3(starts[index] as number),
    end: round3(Math.max(starts[index] as number, ends[index] as number)),
  }));
}

/**
 * OpenAI-compatible `verbose_json` transcription response:
 * { text, duration, words?: [{ word, start, end }], segments?: [{ start, end, text, words? }] }
 */
export function whisperToTranscript(
  payload: unknown,
  provider: string,
  model: string,
  fallbackDurationSec: number,
): Transcript {
  const root = isRecord(payload) ? payload : {};
  const segments = Array.isArray(root.segments) ? root.segments.filter(isRecord) : [];
  let text = str(root.text)?.trim() ?? "";
  if (!text && segments.length) {
    text = segments
      .map((s) => str(s.text)?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
  }
  const tokens = tokenize(text);

  const lastSegmentEnd = segments.length ? num(segments[segments.length - 1].end) : null;
  const durationSec = num(root.duration) ?? lastSegmentEnd ?? fallbackDurationSec;
  const base = { text: tokens.join(" "), durationSec, provider, model };

  if (tokens.length === 0) return { ...base, words: [], hasTimings: false };

  // 1. Word-level timings, at the top level or inside segments.
  let timed = readTimedWords(root.words);
  if (timed.length === 0) timed = segments.flatMap((s) => readTimedWords(s.words));
  const aligned = alignWords(tokens, timed);
  if (aligned) return { ...base, words: aligned, hasTimings: true };

  // 2. Segment timings: accurate to the phrase, spread evenly inside it.
  const timedSegments = segments
    .map((s) => ({ start: num(s.start), end: num(s.end), tokens: tokenize(str(s.text) ?? "") }))
    .filter((s): s is { start: number; end: number; tokens: string[] } => s.start !== null && s.end !== null);
  const segmentTokenCount = timedSegments.reduce((sum, s) => sum + s.tokens.length, 0);
  if (timedSegments.length > 0 && segmentTokenCount === tokens.length) {
    const words = timedSegments.flatMap((s) => spreadEvenly(s.tokens, s.start, s.end));
    return { ...base, words, hasTimings: true };
  }

  // 3. Text only.
  return { ...base, words: spreadEvenly(tokens, 0, durationSec), hasTimings: false };
}

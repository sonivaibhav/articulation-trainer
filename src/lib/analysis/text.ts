import type { Sentence, Word } from "../types";

/**
 * Lower-cases a transcribed word and strips surrounding punctuation, keeping
 * inner apostrophes and hyphens ("don't", "uh-huh").
 */
export function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/[^a-z0-9%]+$/, "");
}

/** Trailing punctuation of a transcribed word, for example "," or "?". */
export function trailingPunctuation(raw: string): string {
  const match = raw.match(/[^A-Za-z0-9%]+$/);
  return match ? match[0] : "";
}

const ABBREVIATIONS = new Set([
  "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "inc", "ltd", "co",
  "e.g", "i.e", "u.s", "u.k", "a.m", "p.m", "approx",
]);

/** True when the word closes a sentence. */
export function endsSentence(raw: string): boolean {
  const tail = trailingPunctuation(raw);
  if (!/[.!?\u2026]/.test(tail)) return false;
  if (tail.includes("?") || tail.includes("!")) return true;
  // A lone period after a known abbreviation or a single letter is not a stop.
  const norm = normalizeToken(raw).replace(/\.$/, "");
  if (ABBREVIATIONS.has(norm)) return false;
  if (/^[a-z]$/.test(norm) && norm !== "i" && norm !== "a") return false;
  return true;
}

/** True when the word is followed by a comma-like break. */
export function hasBreakAfter(raw: string): boolean {
  return /[,;:\u2014\u2013]/.test(trailingPunctuation(raw)) || /(?:--|\s-)$/.test(raw);
}

/**
 * Splits words into sentences using the transcript's punctuation. When the
 * provider returns no punctuation at all, falls back to pauses and length so
 * that later steps still get reasonable units.
 */
export function splitSentences(words: Word[]): Sentence[] {
  if (words.length === 0) return [];
  const punctuated = words.some((w) => endsSentence(w.text));
  const sentences: Sentence[] = [];
  let start = 0;

  const push = (end: number) => {
    const slice = words.slice(start, end + 1);
    sentences.push({
      index: sentences.length,
      text: slice.map((w) => w.text).join(" "),
      startWord: start,
      endWord: end,
      startSec: slice[0].start,
      endSec: slice[slice.length - 1].end,
    });
    start = end + 1;
  };

  for (let i = 0; i < words.length; i++) {
    const last = i === words.length - 1;
    if (punctuated) {
      if (endsSentence(words[i].text) || last) push(i);
      continue;
    }
    const gap = last ? 0 : words[i + 1].start - words[i].end;
    const length = i - start + 1;
    if (last || (gap >= 0.7 && length >= 4) || length >= 28) push(i);
  }
  return sentences;
}

/** Counts words in free text, used for rewrites and typed topics. */
export function countWords(text: string): number {
  const matches = text.trim().match(/[A-Za-z0-9%$][A-Za-z0-9%$'’.-]*/g);
  return matches ? matches.length : 0;
}

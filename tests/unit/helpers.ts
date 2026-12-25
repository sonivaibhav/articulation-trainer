import type { Transcript, Word } from "@/lib/types";

/**
 * Builds timed words from plain text, spreading them evenly at the given pace.
 * A token like "<2.5>" inserts a silence of that many seconds.
 */
export function wordsFrom(text: string, wpm = 150, startAt = 0.2): Word[] {
  const perWord = 60 / wpm;
  const words: Word[] = [];
  let t = startAt;
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const pause = token.match(/^<([\d.]+)>$/);
    if (pause) {
      t += Number(pause[1]);
      continue;
    }
    words.push({ text: token, start: t, end: t + perWord * 0.8 });
    t += perWord;
  }
  return words;
}

export function transcriptFrom(text: string, wpm = 150): Transcript {
  const words = wordsFrom(text, wpm);
  const last = words[words.length - 1];
  return {
    text: words.map((w) => w.text).join(" "),
    words,
    durationSec: last ? last.end + 0.3 : 0,
    provider: "test",
    hasTimings: true,
  };
}

/** Labels of the markers found, in order. */
export function labels(markers: { label: string }[]): string[] {
  return markers.map((m) => m.label);
}

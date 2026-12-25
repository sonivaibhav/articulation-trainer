import type { Marker, MarkerType, Word } from "../types";
import { endsSentence, hasBreakAfter, normalizeToken } from "./text";

/**
 * Finds filler words and hedges in a transcript.
 *
 * Three kinds are reported:
 *  - hesitation: sounds such as "um" and "uh"
 *  - crutch: words that carry no meaning where they stand ("you know", "like,", "basically")
 *  - hedge: softeners that weaken a statement ("I think", "kind of", "maybe")
 *
 * Many of these words also have honest uses ("I would like to", "this kind of
 * problem"). A wrong accusation costs more trust than a missed filler, so the
 * ambiguous ones are only counted when the surrounding words or punctuation
 * make the filler reading likely.
 */

/** um, umm, uh, uhh, uhm, er, erm, ah, ahh, eh, hm, hmm, mm, mhm, mhmm */
const HESITATION = /^(?:u+h+m*|u+m+|e+r+m*|a+h+|e+h+|h+m+|m+h*m+|mm+)$/;

export function isHesitation(norm: string): boolean {
  return HESITATION.test(norm);
}

interface Context {
  /** Normalised tokens. */
  n: string[];
  words: Word[];
  /** Index of the first and last word of the candidate phrase. */
  i: number;
  j: number;
  prev: string;
  next: string;
  breakBefore: boolean;
  breakAfter: boolean;
  sentenceStart: boolean;
  sentenceEnd: boolean;
}

interface Rule {
  phrase: string[];
  type: Exclude<MarkerType, "hesitation">;
  /** Extra condition. Without one the phrase always counts. */
  when?: (c: Context) => boolean;
  label?: string;
}

const CLAUSE_WORDS = new Set(["what", "that", "how", "why", "when", "where", "who", "whether", "if"]);
const DETERMINERS = new Set([
  "this", "that", "these", "those", "what", "which", "any", "some", "the", "a", "an", "every", "each",
  "same", "another", "other", "all", "one", "no", "right", "wrong", "different", "new", "certain",
]);
/** Words that make "like" a comparison or a verb rather than a filler. */
const LIKE_OK_BEFORE = new Set([
  "would", "i'd", "we'd", "you'd", "they'd", "he'd", "she'd", "looks", "look", "looked", "feel", "feels",
  "felt", "sounds", "sound", "sounded", "seems", "seem", "seemed", "something", "anything", "nothing",
  "things", "just", "more", "much", "really", "don't", "doesn't", "didn't", "do", "does", "did", "to",
  "i", "we", "you", "they", "people", "customers", "users", "not", "exactly", "almost", "act", "acts",
]);
const LIKE_INTENSIFIERS = new Set([
  "really", "super", "so", "totally", "literally", "basically", "maybe", "kind", "sort", "kinda", "very",
  "pretty", "actually", "honestly",
]);
const I_MEAN_OK_AFTER = new Set(["it", "that", "this", "what", "to", "by", "the", "when", "is"]);

const RULES: Rule[] = [
  // ---- crutch phrases, longest first ----
  { phrase: ["you", "know", "what", "i", "mean"], type: "crutch" },
  { phrase: ["you", "know", "what", "i'm", "saying"], type: "crutch" },
  { phrase: ["at", "the", "end", "of", "the", "day"], type: "crutch" },
  { phrase: ["if", "that", "makes", "sense"], type: "hedge" },
  { phrase: ["does", "that", "make", "sense"], type: "hedge" },
  { phrase: ["to", "be", "honest"], type: "crutch" },
  { phrase: ["and", "so", "on", "and", "so", "forth"], type: "crutch" },
  { phrase: ["or", "whatever"], type: "crutch" },
  { phrase: ["and", "stuff"], type: "crutch" },
  { phrase: ["and", "everything"], type: "crutch", when: (c) => c.sentenceEnd || c.breakAfter },
  { phrase: ["so", "yeah"], type: "crutch" },
  { phrase: ["okay", "so"], type: "crutch", when: (c) => c.sentenceStart },
  { phrase: ["ok", "so"], type: "crutch", when: (c) => c.sentenceStart, label: "okay so" },
  {
    phrase: ["you", "know"],
    type: "crutch",
    when: (c) => c.breakAfter || c.sentenceEnd || (c.breakBefore && !CLAUSE_WORDS.has(c.next)),
  },
  {
    phrase: ["i", "mean"],
    type: "crutch",
    when: (c) => c.breakAfter || ((c.sentenceStart || c.breakBefore) && !I_MEAN_OK_AFTER.has(c.next)),
  },
  { phrase: ["basically"], type: "crutch" },
  { phrase: ["literally"], type: "crutch" },
  { phrase: ["honestly"], type: "crutch" },
  { phrase: ["anyway"], type: "crutch", when: (c) => c.sentenceStart },
  { phrase: ["anyways"], type: "crutch", label: "anyway" },
  { phrase: ["well"], type: "crutch", when: (c) => c.sentenceStart && c.breakAfter },
  { phrase: ["yeah"], type: "crutch", when: (c) => c.sentenceStart && (c.breakAfter || c.sentenceEnd) },
  // ", right?" as a tag question. "Is that right?" has no break before it and is left alone.
  { phrase: ["right"], type: "crutch", when: (c) => /\?/.test(c.words[c.j].text) && c.breakBefore, label: "right?" },
  {
    // "So," as a throat-clearing opener. Mid-sentence "so" is a real connector.
    phrase: ["so"],
    type: "crutch",
    when: (c) => c.sentenceStart && (c.breakAfter || c.i === 0),
    label: "so (opener)",
  },
  {
    phrase: ["like"],
    type: "crutch",
    when: (c) => {
      if (c.next === "like") return true; // "like like"
      if (isHesitation(c.next) || isHesitation(c.prev)) return true; // "like, um"
      // "it was, like, three weeks" / "Like, we tried". "What I like, is…" stays a verb.
      if (c.breakAfter) return c.breakBefore || !LIKE_OK_BEFORE.has(c.prev);
      if (["was", "were", "is", "i'm", "he's", "she's", "they're", "we're", "it's"].includes(c.prev) && c.breakBefore)
        return true;
      if (LIKE_INTENSIFIERS.has(c.next) && !LIKE_OK_BEFORE.has(c.prev)) return true; // "it was like really hard"
      return false;
    },
  },

  // ---- hedges ----
  { phrase: ["i", "feel", "like"], type: "hedge" },
  { phrase: ["i", "would", "say"], type: "hedge" },
  { phrase: ["i'd", "say"], type: "hedge", label: "i would say" },
  { phrase: ["i'm", "not", "sure"], type: "hedge" },
  { phrase: ["i", "am", "not", "sure"], type: "hedge", label: "i'm not sure" },
  { phrase: ["i", "just", "wanted"], type: "hedge", label: "i just wanted to" },
  { phrase: ["just", "wanted", "to"], type: "hedge", label: "i just wanted to" },
  { phrase: ["just", "a", "quick"], type: "hedge" },
  { phrase: ["a", "little", "bit"], type: "hedge" },
  { phrase: ["more", "or", "less"], type: "hedge" },
  { phrase: ["i", "think"], type: "hedge" },
  { phrase: ["i", "guess"], type: "hedge" },
  { phrase: ["i", "suppose"], type: "hedge" },
  { phrase: ["kind", "of"], type: "hedge", when: (c) => !DETERMINERS.has(c.prev) },
  { phrase: ["sort", "of"], type: "hedge", when: (c) => !DETERMINERS.has(c.prev) },
  { phrase: ["kinda"], type: "hedge", label: "kind of" },
  { phrase: ["sorta"], type: "hedge", label: "sort of" },
  { phrase: ["maybe"], type: "hedge" },
  { phrase: ["perhaps"], type: "hedge" },
  { phrase: ["probably"], type: "hedge" },
  { phrase: ["possibly"], type: "hedge" },
  { phrase: ["hopefully"], type: "hedge" },
  { phrase: ["somewhat"], type: "hedge" },
  { phrase: ["sorry"], type: "hedge", when: (c) => c.sentenceStart },
];

/** Rules indexed by their first word, longest phrase first. */
const RULES_BY_HEAD = new Map<string, Rule[]>();
for (const rule of RULES) {
  const list = RULES_BY_HEAD.get(rule.phrase[0]) ?? [];
  list.push(rule);
  RULES_BY_HEAD.set(rule.phrase[0], list);
}
for (const list of RULES_BY_HEAD.values()) list.sort((a, b) => b.phrase.length - a.phrase.length);

export function findMarkers(words: Word[]): Marker[] {
  const n = words.map((w) => normalizeToken(w.text));
  const markers: Marker[] = [];

  let i = 0;
  while (i < words.length) {
    const token = n[i];
    if (!token) {
      i++;
      continue;
    }
    if (isHesitation(token)) {
      markers.push({ type: "hesitation", label: canonicalHesitation(token), start: i, end: i });
      i++;
      continue;
    }

    let matched: Marker | null = null;
    const candidates = RULES_BY_HEAD.get(token);
    if (candidates) {
      for (const rule of candidates) {
        const j = i + rule.phrase.length - 1;
        if (j >= words.length) continue;
        let same = true;
        for (let k = 1; k < rule.phrase.length; k++) {
          if (n[i + k] !== rule.phrase[k]) {
            same = false;
            break;
          }
        }
        if (!same) continue;
        if (rule.when) {
          const context: Context = {
            n,
            words,
            i,
            j,
            prev: i > 0 ? n[i - 1] : "",
            next: j + 1 < words.length ? n[j + 1] : "",
            breakBefore: i > 0 && hasBreakAfter(words[i - 1].text),
            breakAfter: hasBreakAfter(words[j].text),
            sentenceStart: i === 0 || endsSentence(words[i - 1].text),
            sentenceEnd: j === words.length - 1 || endsSentence(words[j].text),
          };
          if (!rule.when(context)) continue;
        }
        matched = { type: rule.type, label: rule.label ?? rule.phrase.join(" "), start: i, end: j };
        break;
      }
    }

    if (matched) {
      markers.push(matched);
      i = matched.end + 1;
    } else {
      i++;
    }
  }
  return markers;
}

function canonicalHesitation(norm: string): string {
  if (/^u+h*m+$/.test(norm)) return "um";
  if (/^u+h+$/.test(norm)) return "uh";
  if (/^e+r+m*$/.test(norm)) return "er";
  if (/^a+h+$/.test(norm)) return "ah";
  if (/^e+h+$/.test(norm)) return "eh";
  if (/^h+m+$/.test(norm)) return "hmm";
  return "mm";
}

/** Counts markers per label. */
export function tally(markers: Marker[], types: MarkerType[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of markers) {
    if (!types.includes(m.type)) continue;
    counts[m.label] = (counts[m.label] ?? 0) + 1;
  }
  return counts;
}

/** Labels sorted by how often they occur, most frequent first. */
export function topLabels(breakdown: Record<string, number>, limit = 3): string[] {
  return Object.entries(breakdown)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label]) => label);
}

export interface Segment {
  text: string;
  type: MarkerType | null;
  /** Index of the first word in this segment. */
  startWord: number;
}

/**
 * Turns words and markers into display segments: plain runs and highlighted
 * phrases, in order, ready to render with spaces between them.
 */
export function toSegments(words: Word[], markers: Marker[]): Segment[] {
  const segments: Segment[] = [];
  const byStart = new Map(markers.map((m) => [m.start, m]));
  let buffer: string[] = [];
  let bufferStart = 0;

  const flush = () => {
    if (buffer.length) segments.push({ text: buffer.join(" "), type: null, startWord: bufferStart });
    buffer = [];
  };

  let i = 0;
  while (i < words.length) {
    const marker = byStart.get(i);
    if (marker) {
      flush();
      const text = words
        .slice(marker.start, marker.end + 1)
        .map((w) => w.text)
        .join(" ");
      segments.push({ text, type: marker.type, startWord: marker.start });
      i = marker.end + 1;
      bufferStart = i;
    } else {
      if (buffer.length === 0) bufferStart = i;
      buffer.push(words[i].text);
      i++;
    }
  }
  flush();
  return segments;
}

import { FILLERS, PACE } from "../analysis/delivery";
import { topLabels } from "../analysis/markers";
import { normalizeToken } from "../analysis/text";
import type { CoachFix, Coaching, DeliveryMetrics, RoundKind, Sentence } from "../types";

/**
 * The built-in coach. It needs no language model and no network: everything
 * here is derived from measurements and a few patterns in the opening
 * sentences. It cannot judge content, so it never scores the message and never
 * writes a rewrite. It is used when no AI coach is configured, when the AI
 * coach fails, and to show a first cue seconds after a take ends.
 */

/** Phrases that announce the main point. */
const POINT_SIGNALS = [
  "bottom line",
  "my recommendation",
  "i recommend",
  "we recommend",
  "we should",
  "we need to",
  "i need",
  "we need",
  "i'm asking",
  "i am asking",
  "my ask",
  "the ask is",
  "the answer is",
  "the short answer",
  "the short version",
  "in short",
  "the headline",
  "my position",
  "i propose",
  "we propose",
  "the decision",
  "i want to",
  "we will",
  "we are going to",
  "we're going to",
  "i've decided",
  "we've decided",
  "the plan is",
  "my view is",
  "here is what happened",
  "here's what happened",
];

/** Openers that delay the point. */
const WIND_UPS = [
  "i wanted to talk",
  "i just wanted to",
  "i wanted to give",
  "i wanted to take",
  "let me start by",
  "let me give you some",
  "let me give you a little",
  "let me begin",
  "a little bit of background",
  "some background",
  "a bit of background",
  "to give you some context",
  "for context",
  "as you know",
  "as you all know",
  "thanks for having",
  "thank you for having",
  "thanks for the time",
  "thank you for the time",
  "before i start",
  "before i begin",
  "first of all",
  "so basically",
  "so today",
  "today i want to",
  "today i'm going to",
  "i'm going to talk about",
  "i'd like to talk about",
  "i would like to talk about",
];

function normalizeSentence(text: string): string {
  return text
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean)
    .join(" ");
}

export interface OpeningCheck {
  /** True, false, or null when the patterns are not conclusive. */
  bottomLineFirst: boolean | null;
  bottomLineSentence: number | null;
  /** The wind-up phrase found in the opening, if any. */
  windUp: string | null;
}

/** Looks for point-announcing phrases and wind-ups in the first sentences. */
export function checkOpening(sentences: Sentence[]): OpeningCheck {
  const opening = sentences.slice(0, 2).map((s) => normalizeSentence(s.text));
  let windUp: string | null = null;
  let bottomLineSentence: number | null = null;

  opening.forEach((sentence, index) => {
    if (bottomLineSentence === null && POINT_SIGNALS.some((p) => sentence.includes(p))) {
      bottomLineSentence = index;
    }
    if (windUp === null) {
      const found = WIND_UPS.find((p) => sentence.includes(p));
      if (found) windUp = found;
    }
  });

  if (bottomLineSentence !== null) return { bottomLineFirst: true, bottomLineSentence, windUp };

  // Look further in: a point that only shows up later is a late bottom line.
  for (let i = 2; i < sentences.length; i++) {
    const sentence = normalizeSentence(sentences[i].text);
    if (POINT_SIGNALS.some((p) => sentence.includes(p))) {
      return { bottomLineFirst: false, bottomLineSentence: i, windUp };
    }
  }

  if (windUp) return { bottomLineFirst: false, bottomLineSentence: null, windUp };
  return { bottomLineFirst: null, bottomLineSentence: null, windUp: null };
}

function quoteList(labels: string[]): string {
  const quoted = labels.map((l) => `“${l.replace(" (opener)", "")}”`);
  if (quoted.length <= 1) return quoted.join("");
  return `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
}

function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export interface HeuristicInput {
  delivery: DeliveryMetrics;
  sentences: Sentence[];
  kind: RoundKind;
  /** A good length for this round, in seconds. */
  targetSec: number;
  /** The hard limit for this round, in seconds. */
  limitSec: number;
}

interface Candidate extends CoachFix {
  /** Higher means more important. */
  weight: number;
  focus: string;
}

function collectFixes(input: HeuristicInput, opening: OpeningCheck): Candidate[] {
  const { delivery, kind, targetSec, limitSec } = input;
  const out: Candidate[] = [];

  if (opening.bottomLineFirst === false) {
    out.push({
      weight: 100,
      issue: opening.windUp
        ? `You opened with “${opening.windUp}…” before getting to your point.`
        : "Your main point arrived after the opening sentences.",
      tryInstead:
        kind === "curveball"
          ? "Answer the question in your first sentence, then give one reason."
          : "Start with the conclusion: “The bottom line is…”. Give the background only if they ask.",
      focus: kind === "curveball" ? "Answer in your first sentence." : "Say your point in the first sentence.",
    });
  }

  if (delivery.fillersPerMin !== null && delivery.fillersPerMin > FILLERS.clean) {
    const top = topLabels(delivery.fillerBreakdown, 2);
    const heavy = delivery.fillersPerMin > FILLERS.heavy;
    out.push({
      weight: heavy ? 90 : 55,
      issue: `${delivery.fillerCount} filler words, about ${delivery.fillersPerMin} a minute${
        top.length ? `, mostly ${quoteList(top)}` : ""
      }.`,
      tryInstead: "When you feel one coming, close your mouth and pause for a beat. Silence sounds confident.",
      focus: "Pause silently instead of filling.",
    });
  }

  if (delivery.wpm !== null && delivery.wpm > PACE.okMax) {
    out.push({
      weight: delivery.wpm > PACE.fastCeiling ? 85 : 50,
      issue: `You spoke at ${delivery.wpm} words a minute. Listeners follow best at ${PACE.idealMin} to ${PACE.idealMax}.`,
      tryInstead: "Finish a sentence, take a full breath, then start the next one.",
      focus: "Slow down. Breathe after each sentence.",
    });
  } else if (delivery.wpm !== null && delivery.wpm < PACE.okMin) {
    out.push({
      weight: delivery.wpm < PACE.slowFloor ? 70 : 40,
      issue: `You spoke at ${delivery.wpm} words a minute, slower than the ${PACE.idealMin} to ${PACE.idealMax} that keeps attention.`,
      tryInstead: "Decide your first sentence before you start, then keep the energy moving between ideas.",
      focus: "Keep it moving. Know your next sentence.",
    });
  }

  if (delivery.hedgeCount >= 3) {
    const top = topLabels(delivery.hedgeBreakdown, 2);
    out.push({
      weight: 60,
      issue: `${delivery.hedgeCount} hedges${top.length ? ` such as ${quoteList(top)}` : ""} softened what you said.`,
      tryInstead: "State it flat. “We should move the date” lands harder than “I think maybe we should”.",
      focus: "State it flat. No “I think”.",
    });
  }

  if (delivery.sentenceCount >= 2 && delivery.avgSentenceWords > 28) {
    out.push({
      weight: 45,
      issue: `Your sentences averaged ${Math.round(delivery.avgSentenceWords)} words, which is hard to follow by ear.`,
      tryInstead: "One idea per sentence. Aim for under 20 words, then stop and start a new one.",
      focus: "Short sentences. One idea each.",
    });
  }

  if (kind !== "first" && delivery.durationSec > targetSec + 10 && targetSec < limitSec) {
    out.push({
      weight: 48,
      issue: `This take ran ${formatClock(delivery.durationSec)}. The aim for this round was about ${formatClock(targetSec)}.`,
      tryInstead: "Cut the background and your weakest supporting point. Keep the conclusion and the ask.",
      focus: "Cut one thing. End sooner.",
    });
  }

  if (delivery.leadInSec >= 4) {
    out.push({
      weight: 30,
      issue: `It took ${Math.round(delivery.leadInSec)} seconds before your first word.`,
      tryInstead: "Use the prep time to choose your first sentence, so you can start on the beat.",
      focus: "Have your first sentence ready.",
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}

function pickStrength(input: HeuristicInput, opening: OpeningCheck): string {
  const { delivery } = input;
  if (opening.bottomLineFirst === true) return "You put your point in the opening, where it belongs.";
  if (delivery.fillersPerMin !== null && delivery.fillersPerMin <= 1) {
    return "Very clean delivery: almost no filler words.";
  }
  if (delivery.wpm !== null && delivery.wpm >= PACE.idealMin && delivery.wpm <= PACE.idealMax) {
    return `Your pace was right in the range that is easiest to follow, at ${delivery.wpm} words a minute.`;
  }
  if (delivery.fillersPerMin !== null && delivery.fillersPerMin <= FILLERS.clean) {
    return "Few filler words. Your delivery sounded controlled.";
  }
  if (delivery.hedgeCount === 0 && delivery.wordCount >= 40) {
    return "No hedging: you stated things without softening them.";
  }
  if (delivery.wpm !== null && delivery.wpm >= PACE.okMin && delivery.wpm <= PACE.okMax) {
    return `Your pace was comfortable to follow, at ${delivery.wpm} words a minute.`;
  }
  return "You finished the take. Repetition is what builds the habit.";
}

const DEFAULT_FOCUS: Record<RoundKind, string> = {
  first: "Say your point in the first sentence.",
  sharpen: "Same point, fewer words.",
  curveball: "Answer first, then one reason.",
};

/** One cue for the next take, from measurements alone. */
export function quickCue(input: HeuristicInput): string {
  if (input.delivery.tooShort) return "Keep talking. Fill the time with your structure.";
  const opening = checkOpening(input.sentences);
  const fixes = collectFixes(input, opening);
  return fixes.length ? fixes[0].focus : DEFAULT_FOCUS[input.kind];
}

/** Coaching from measurements and opening patterns only. */
export function heuristicCoaching(input: HeuristicInput): Coaching {
  if (input.delivery.tooShort) {
    return {
      source: "rules",
      coreMessage: null,
      bottomLineFirst: null,
      bottomLineSentence: null,
      frameworkParts: [],
      scores: null,
      strength: null,
      fixes: [
        {
          issue: "There was too little speech in this take to coach.",
          tryInstead: "Check that the microphone hears you, then talk through every part of the structure.",
        },
      ],
      nextFocus: "Keep talking. Fill the time with your structure.",
      rewrite: null,
    };
  }

  const opening = checkOpening(input.sentences);
  const candidates = collectFixes(input, opening);

  return {
    source: "rules",
    coreMessage: null,
    bottomLineFirst: opening.bottomLineFirst,
    bottomLineSentence: opening.bottomLineSentence,
    frameworkParts: [],
    scores: null,
    strength: pickStrength(input, opening),
    fixes: candidates.slice(0, 3).map(({ issue, tryInstead }) => ({ issue, tryInstead })),
    nextFocus: candidates.length ? candidates[0].focus : DEFAULT_FOCUS[input.kind],
    rewrite: null,
  };
}

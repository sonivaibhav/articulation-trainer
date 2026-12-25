import type { Framework, FrameworkId } from "./types";

/**
 * The speaking structures the app drills. Every one of them is "answer first"
 * or takes a one-line headline, so the "did the main point come first" check
 * means the same thing across all of them.
 */
export const FRAMEWORKS: Record<FrameworkId, Framework> = {
  bluf: {
    id: "bluf",
    name: "BLUF",
    longName: "Bottom Line Up Front",
    tagline: "Say the conclusion first, then earn it.",
    bestFor: "Updates, requests and escalations",
    parts: [
      { key: "bottom_line", label: "Bottom line", cue: "The one thing they must know or decide" },
      { key: "support", label: "Key support", cue: "The two or three facts that justify it" },
      { key: "ask", label: "Ask or next step", cue: "What you need, from whom, by when" },
    ],
    upfront: "The conclusion or the ask is stated in the first one or two sentences.",
    opener: "The bottom line is…",
  },
  prep: {
    id: "prep",
    name: "PREP",
    longName: "Point, Reason, Example, Point",
    tagline: "Take a position and prove it.",
    bestFor: "Opinions, recommendations and pushback",
    parts: [
      { key: "point", label: "Point", cue: "Your position in one sentence" },
      { key: "reason", label: "Reason", cue: "The strongest reason behind it" },
      { key: "example", label: "Example", cue: "One concrete case or number" },
      { key: "point_again", label: "Point again", cue: "Restate the position and what follows" },
    ],
    upfront: "The position is stated in the first one or two sentences.",
    opener: "My recommendation is…",
  },
  star: {
    id: "star",
    name: "STAR-L",
    longName: "Situation, Task, Action, Result, Learning",
    tagline: "Tell a story with a point.",
    bestFor: "Interview answers and stories about your work",
    parts: [
      { key: "situation", label: "Situation", cue: "Where and when, in one or two sentences" },
      { key: "task", label: "Task", cue: "What you were responsible for" },
      { key: "action", label: "Action", cue: "What you did, in the first person" },
      { key: "result", label: "Result", cue: "What changed, with a number if you have one" },
      { key: "learning", label: "Learning", cue: "What you would repeat or change" },
    ],
    upfront: "The story opens with a one-line headline: the result or the point of the story.",
    opener: "The short version: I…",
  },
  wsn: {
    id: "wsn",
    name: "What, So what, Now what",
    longName: "What, So what, Now what",
    tagline: "Fact, meaning, action.",
    bestFor: "Bad news, incidents, feedback and change",
    parts: [
      { key: "what", label: "What", cue: "What happened or what is true, plainly" },
      { key: "so_what", label: "So what", cue: "Why it matters to this audience" },
      { key: "now_what", label: "Now what", cue: "What happens next and who does it" },
    ],
    upfront: "The plain fact, the 'what', is stated in the first one or two sentences without a wind-up.",
    opener: "Here is what happened…",
  },
  pyramid: {
    id: "pyramid",
    name: "Pyramid",
    longName: "Answer first, then three supports",
    tagline: "One answer, three pillars.",
    bestFor: "Decisions, overviews and executive summaries",
    parts: [
      { key: "answer", label: "Answer", cue: "Your answer or headline in one sentence" },
      { key: "supports", label: "Three supports", cue: "Three distinct reasons or parts, signposted" },
      { key: "close", label: "Close", cue: "Restate the answer and the next step" },
    ],
    upfront: "The answer or headline is stated in the first one or two sentences.",
    opener: "The answer is… for three reasons.",
  },
  psb: {
    id: "psb",
    name: "PSB",
    longName: "Problem, Solution, Benefit",
    tagline: "Make them feel the problem, then solve it.",
    bestFor: "Pitches, proposals and requests for budget",
    parts: [
      { key: "problem", label: "Problem", cue: "The pain, for whom, and what it costs" },
      { key: "solution", label: "Solution", cue: "What you propose, concretely" },
      { key: "benefit", label: "Benefit", cue: "What gets better, with a number" },
      { key: "ask", label: "Ask", cue: "The decision or resource you need" },
    ],
    upfront:
      "The opening names the problem and what the speaker proposes, so the listener knows where this is going within two sentences.",
    opener: "We are losing… and I want to fix it by…",
  },
};

export const FRAMEWORK_LIST: Framework[] = Object.values(FRAMEWORKS);

export function getFramework(id: FrameworkId): Framework {
  return FRAMEWORKS[id] ?? FRAMEWORKS.bluf;
}

/**
 * The third round is a follow-up question. A short answer does not need the
 * full structure of the day, so it is judged against this compact one.
 */
export const CURVEBALL_PARTS = [
  { key: "answer", label: "Answer", cue: "The direct answer in your first sentence" },
  { key: "because", label: "Because", cue: "One reason or fact" },
  { key: "close", label: "Close", cue: "What it means or what happens next" },
];

export function partsForRound(frameworkId: FrameworkId, kind: "first" | "sharpen" | "curveball") {
  return kind === "curveball" ? CURVEBALL_PARTS : getFramework(frameworkId).parts;
}

import type { CoachOutputLoose } from "../../coach/schema";
import { partsForRound } from "../../frameworks";
import type { EvaluateRequest, RoundKind } from "../../types";

/**
 * Demo mode. Sample coaching that matches the sample transcripts in
 * `stt/mock.ts`, so the review screens can be explored without any key.
 */
interface Sample {
  core: string;
  bottomLineFirst: boolean;
  /** Words to look for to locate the bottom line in the transcript. */
  bottomLineHint: string;
  scores: { structure: number; clarity: number; concision: number; presence: number };
  strength: string;
  fixes: { issue: string; try_instead: string }[];
  nextFocus: string;
  rewrite: string;
  /** How many of the structure's parts to mark as covered, from the end. */
  missingFirstPart: boolean;
}

const SAMPLES: Record<RoundKind, Sample> = {
  first: {
    core: "The launch needs to move by two weeks because testing found problems late.",
    bottomLineFirst: false,
    bottomLineHint: "more time",
    scores: { structure: 2, clarity: 3, concision: 2, presence: 2 },
    strength: "You flagged the slip early and you ended on a clear ask: “can we move the date by two weeks?”",
    fixes: [
      {
        issue: "The point arrived five sentences in, after “I wanted to give you a quick update on where we are”.",
        try_instead: "Open with it: “We need to move the launch by two weeks.” Then explain why.",
      },
      {
        issue: "“I think”, “probably” and “I guess” made a firm request sound like a guess.",
        try_instead: "“We need two more weeks. With them, we ship clean.”",
      },
      {
        issue: "“A couple of issues” and “some problems” do not tell them how serious it is.",
        try_instead: "Give the number and the impact: “Testing found three issues in the main flow.”",
      },
    ],
    nextFocus: "Open with the two-week ask.",
    rewrite:
      "We need to move the launch by two weeks. Testing found [number] issues late, and fixing them properly takes until [date]. " +
      "The core work is done and the fixes are already in progress. We looked at cutting scope, but the remaining pieces depend on " +
      "each other, so it wouldn't save time. With two more weeks, we ship with confidence. Can I get your approval to move the date?",
    missingFirstPart: true,
  },
  sharpen: {
    core: "Approve a two-week move of the launch today so the fixes can land and partners can be told.",
    bottomLineFirst: true,
    bottomLineHint: "bottom line",
    scores: { structure: 4, clarity: 4, concision: 4, presence: 3 },
    strength: "You applied the cue: “we need to move the launch by two weeks” was your very first sentence.",
    fixes: [
      {
        issue: "You closed with “I think that is the right call”, which reopens a decision you had just asked for.",
        try_instead: "Stop after the ask: “I need your approval today so we can tell the partners tomorrow.”",
      },
    ],
    nextFocus: "End on the ask, then stop.",
    rewrite:
      "We need to move the launch by two weeks. Testing found three issues late, and fixing them properly takes until the ninth. " +
      "If we ship on the original date, we ship with known problems in the main flow. With two more weeks, we ship clean. " +
      "Cutting scope wouldn't help, because the remaining pieces depend on each other. " +
      "I need your approval today so we can tell the partners tomorrow.",
    missingFirstPart: false,
  },
  curveball: {
    core: "The main risk is that the fixes uncover more problems, and it is managed by doing the riskiest fix first.",
    bottomLineFirst: true,
    bottomLineHint: "biggest risk",
    scores: { structure: 4, clarity: 3, concision: 4, presence: 4 },
    strength: "You answered the question in your first sentence and committed to telling them “that day, not at the deadline”.",
    fixes: [
      {
        issue: "“Something else” is vague for a risk you are asking them to accept.",
        try_instead: "Name it: “The biggest risk is that the payment fix breaks [the related flow].”",
      },
    ],
    nextFocus: "Name the risk in concrete terms.",
    rewrite:
      "The biggest risk is that the fixes uncover another problem. We're doing the highest-risk fix first, by Wednesday, " +
      "so we'll know early. If the date moves again, you'll hear it from me that day.",
    missingFirstPart: false,
  },
};

export async function coachWithMock(request: EvaluateRequest): Promise<CoachOutputLoose> {
  const sample = SAMPLES[request.round.kind];
  const parts = partsForRound(request.frameworkId, request.round.kind);
  const found = request.sentences.findIndex((s) => s.toLowerCase().includes(sample.bottomLineHint));

  return {
    core_message: sample.core,
    bottom_line_first: sample.bottomLineFirst,
    bottom_line_sentence: found >= 0 ? found : null,
    parts: parts.map((part, index) => {
      const late = sample.missingFirstPart && index === 0;
      return {
        key: part.key,
        covered: !late,
        note: late ? "It was there, but only after a long wind-up." : "Covered in this sample take.",
      };
    }),
    scores: sample.scores,
    strength: sample.strength,
    fixes: sample.fixes,
    next_focus: sample.nextFocus,
    rewrite: sample.rewrite,
  };
}

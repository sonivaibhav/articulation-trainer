import { describe, expect, it } from "vitest";
import { analyzeDelivery } from "@/lib/analysis/delivery";
import { checkOpening, heuristicCoaching, quickCue } from "@/lib/coach/heuristic";
import { COACH_SYSTEM_PROMPT, buildCoachUserPrompt, jsonFormatInstructions } from "@/lib/coach/prompt";
import { CoachOutputSchema, EvaluateRequestSchema, coachOutputJsonSchema, toCoaching } from "@/lib/coach/schema";
import { FRAMEWORKS } from "@/lib/frameworks";
import type { EvaluateRequest } from "@/lib/types";
import { transcriptFrom } from "./helpers";

function analyse(text: string, wpm = 150) {
  return analyzeDelivery(transcriptFrom(text, wpm));
}

const GOOD =
  "The bottom line is we need to move the launch by two weeks. Testing found three payment bugs that block checkout. " +
  "Engineering can fix them by the ninth, and QA needs four more days. I need your approval today so we can tell partners.";

const RAMBLING =
  "So, um, I just wanted to give you a little bit of background on, uh, where we are. " +
  "As you know, um, the team has been, like, really busy and, you know, I think we maybe hit some issues. " +
  "Um, I guess what I am saying is, uh, the bottom line is we probably need two more weeks, kind of.";

describe("checkOpening", () => {
  it("sees a point stated up front", () => {
    const opening = checkOpening(analyse(GOOD).sentences);
    expect(opening.bottomLineFirst).toBe(true);
    expect(opening.bottomLineSentence).toBe(0);
  });

  it("sees a wind-up and a late bottom line", () => {
    const opening = checkOpening(analyse(RAMBLING).sentences);
    expect(opening.bottomLineFirst).toBe(false);
    expect(opening.bottomLineSentence).toBe(2);
    expect(opening.windUp).toBe("i just wanted to");
  });

  it("stays undecided when there is no evidence either way", () => {
    const opening = checkOpening(analyse("Revenue grew nine percent last quarter. Costs were flat across all regions.").sentences);
    expect(opening.bottomLineFirst).toBeNull();
  });
});

describe("heuristicCoaching", () => {
  it("praises a clean, well-opened take and scores nothing it cannot judge", () => {
    const a = analyse(GOOD);
    const coaching = heuristicCoaching({ ...a, kind: "first", targetSec: 120, limitSec: 120 });
    expect(coaching.source).toBe("rules");
    expect(coaching.scores).toBeNull();
    expect(coaching.rewrite).toBeNull();
    expect(coaching.bottomLineFirst).toBe(true);
    expect(coaching.strength).toMatch(/point in the opening/);
    expect(coaching.fixes).toEqual([]);
    expect(coaching.nextFocus).toBe("Say your point in the first sentence.");
  });

  it("puts the late bottom line first, then fillers and hedges", () => {
    const a = analyse(RAMBLING);
    const coaching = heuristicCoaching({ ...a, kind: "first", targetSec: 120, limitSec: 120 });
    expect(coaching.bottomLineFirst).toBe(false);
    expect(coaching.fixes.length).toBeGreaterThanOrEqual(2);
    expect(coaching.fixes.length).toBeLessThanOrEqual(3);
    expect(coaching.fixes[0].issue).toMatch(/i just wanted to/);
    expect(coaching.fixes[1].issue).toMatch(/filler words/);
    expect(coaching.nextFocus).toBe("Say your point in the first sentence.");
  });

  it("flags pace", () => {
    const fast = analyse(GOOD, 200);
    const cue = quickCue({ ...fast, kind: "sharpen", targetSec: 90, limitSec: 105 });
    expect(cue).toMatch(/Slow down/);
    const slow = analyse(GOOD, 100);
    const coaching = heuristicCoaching({ ...slow, kind: "first", targetSec: 120, limitSec: 120 });
    expect(coaching.fixes.some((f) => /slower than/.test(f.issue))).toBe(true);
  });

  it("handles a take with almost no speech", () => {
    const a = analyse("Hello. Testing.");
    const coaching = heuristicCoaching({ ...a, kind: "first", targetSec: 120, limitSec: 120 });
    expect(coaching.strength).toBeNull();
    expect(coaching.fixes).toHaveLength(1);
    expect(quickCue({ ...a, kind: "first", targetSec: 120, limitSec: 120 })).toMatch(/Keep talking/);
  });

  it("gives a round-specific default cue when nothing stands out", () => {
    const a = analyse("Revenue grew nine percent last quarter. Costs were flat across every region we operate in today.");
    expect(quickCue({ ...a, kind: "curveball", targetSec: 60, limitSec: 105 })).toBe("Answer first, then one reason.");
  });
});

const REQUEST: EvaluateRequest = {
  scenario: {
    title: "Launch slips two weeks",
    situation: "Weekly staff meeting with your VP.",
    task: "Tell them the launch is moving and what you need.",
    category: "bad-news",
  },
  frameworkId: "bluf",
  round: { kind: "sharpen", number: 2, of: 3, prompt: "Tell them the launch is moving.", limitSec: 105, targetSec: 90 },
  sentences: ["The bottom line is we slip two weeks.", "I need your approval today."],
  delivery: {
    wpm: 151,
    fillersPerMin: 2.4,
    fillerCount: 3,
    hedgeCount: 1,
    topFillers: ["um"],
    topHedges: ["i think"],
    speakingSec: 75,
    wordCount: 189,
  },
  previous: { coreMessage: "Launch moves two weeks.", nextFocus: "Open with the decision you need.", overall: 61 },
  intendedPoint: "Approve a two-week slip.",
  profile: "Product manager at a payments company.",
};

describe("coach prompt", () => {
  it("includes everything the coach needs, with numbered sentences", () => {
    const prompt = buildCoachUserPrompt(REQUEST);
    expect(prompt).toContain("BLUF (Bottom Line Up Front)");
    for (const part of FRAMEWORKS.bluf.parts) expect(prompt).toContain(`- ${part.key}:`);
    expect(prompt).toContain('kind="sharpen"');
    expect(prompt).toContain("[0] The bottom line is we slip two weeks.");
    expect(prompt).toContain("[1] I need your approval today.");
    expect(prompt).toContain("Cue they were given for this take: Open with the decision you need.");
    expect(prompt).toContain("151 words per minute");
    expect(prompt).toContain("Filler words: 3, 2.4 per minute. Most frequent: um.");
    expect(prompt).toContain("Approve a two-week slip.");
    expect(prompt).toContain("Product manager at a payments company.");
  });

  it("switches to the compact structure for a curveball", () => {
    const prompt = buildCoachUserPrompt({
      ...REQUEST,
      round: { ...REQUEST.round, kind: "curveball", number: 3, prompt: "What if we do nothing?" },
      previous: undefined,
      intendedPoint: undefined,
      profile: undefined,
    });
    expect(prompt).toContain("Direct answer to a follow-up question");
    expect(prompt).toContain("- answer:");
    expect(prompt).toContain("The follow-up question they had to answer: What if we do nothing?");
    expect(prompt).not.toContain("<previous_take>");
    expect(prompt).not.toContain("<about_the_speaker>");
  });

  it("keeps request details out of the cached system prompt", () => {
    expect(COACH_SYSTEM_PROMPT).not.toContain("Launch slips");
    expect(COACH_SYSTEM_PROMPT.length).toBeGreaterThan(2500);
    expect(jsonFormatInstructions(["answer", "because"])).toContain('"key": "because"');
  });
});

describe("coach output", () => {
  const output = {
    core_message: "  The launch moves two weeks and needs approval today. ",
    bottom_line_first: true,
    bottom_line_sentence: 0,
    parts: [
      { key: "ASK", covered: true, note: "Asked for approval today." },
      { key: "bottom_line", covered: true, note: "Stated in the first sentence." },
      { key: "made_up", covered: true, note: "Should be ignored." },
    ],
    scores: { structure: 7, clarity: 4, concision: 0, presence: 3.6 },
    strength: "You opened with the slip.",
    fixes: [
      { issue: "One", try_instead: "A" },
      { issue: "Two", try_instead: "B" },
      { issue: "Three", try_instead: "C" },
      { issue: "Four", try_instead: "D" },
      { issue: "  ", try_instead: "E" },
    ],
    next_focus: "Name the date.",
    rewrite: " We're moving the launch to [date]. ",
  };

  it("normalises model output into the app's shape", () => {
    const coaching = toCoaching(output, {
      parts: FRAMEWORKS.bluf.parts,
      sentenceCount: 2,
      provider: "anthropic",
      model: "claude-haiku-5-5",
    });
    expect(coaching.source).toBe("ai");
    expect(coaching.coreMessage).toBe("The launch moves two weeks and needs approval today.");
    expect(coaching.scores).toEqual({ structure: 5, clarity: 4, concision: 1, presence: 4 });
    expect(coaching.frameworkParts).toEqual([
      { key: "bottom_line", covered: true, note: "Stated in the first sentence." },
      { key: "support", covered: false, note: "" },
      { key: "ask", covered: true, note: "Asked for approval today." },
    ]);
    expect(coaching.fixes).toHaveLength(3);
    expect(coaching.fixes[0]).toEqual({ issue: "One", tryInstead: "A" });
    expect(coaching.rewrite).toBe("We're moving the launch to [date].");
    expect(coaching.bottomLineSentence).toBe(0);
  });

  it("drops a sentence index that is out of range", () => {
    const coaching = toCoaching(
      { ...output, bottom_line_sentence: 9 },
      { parts: FRAMEWORKS.bluf.parts, sentenceCount: 2, provider: "x" },
    );
    expect(coaching.bottomLineSentence).toBeNull();
  });

  it("validates output and requests with the schemas", () => {
    expect(CoachOutputSchema.safeParse(output).success).toBe(false); // 3.6 is not a whole number
    expect(CoachOutputSchema.safeParse({ ...output, scores: { structure: 4, clarity: 4, concision: 3, presence: 4 } }).success).toBe(true);
    expect(CoachOutputSchema.safeParse({ ...output, rewrite: undefined }).success).toBe(false);
    expect(EvaluateRequestSchema.safeParse(REQUEST).success).toBe(true);
    expect(EvaluateRequestSchema.safeParse({ ...REQUEST, sentences: [] }).success).toBe(false);
    expect(EvaluateRequestSchema.safeParse({ ...REQUEST, frameworkId: "nope" }).success).toBe(false);
    const schema = coachOutputJsonSchema() as { type: string; required: string[] };
    expect(schema.type).toBe("object");
    expect(schema.required).toContain("rewrite");
  });
});

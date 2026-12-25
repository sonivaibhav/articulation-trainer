import * as z from "zod/v4";
import type { Coaching, FrameworkPart } from "../types";

/**
 * What the language model must return for one take. Field names are
 * snake_case because that is what models produce most reliably; `toCoaching`
 * maps the result onto the app's own `Coaching` type.
 *
 * The schema sticks to what schema-constrained output supports everywhere:
 * no numeric ranges and no length limits. Scores are an enumeration, and the
 * remaining limits are stated in the descriptions and enforced in `toCoaching`.
 */
const Score = z.literal([1, 2, 3, 4, 5]);

const shape = {
  core_message: z
    .string()
    .describe("The speaker's main point as you heard it, in one sentence of at most 25 words."),
  bottom_line_first: z
    .boolean()
    .describe("True only if the main point lands within the first two sentences."),
  bottom_line_sentence: z
    .number()
    .nullable()
    .describe("Number of the sentence where the main point first lands, counting from 0, or null if it never clearly lands."),
  parts: z
    .array(
      z.object({
        key: z.string().describe("One of the part keys you were given."),
        covered: z.boolean(),
        note: z.string().describe("At most 15 words: what they said for this part, or what was missing."),
      }),
    )
    .describe("One entry per part of the requested structure, in the order given."),
  scores: z.object({
    structure: Score,
    clarity: Score,
    concision: Score,
    presence: Score,
  }),
  strength: z.string().describe("One specific thing they did well. One sentence."),
  fixes: z
    .array(
      z.object({
        issue: z.string().describe("What weakened the take, quoting their words where possible. One sentence."),
        try_instead: z.string().describe("Words they could say instead, or the concrete change to make."),
      }),
    )
    .describe("One to three fixes, most important first."),
  next_focus: z.string().describe("One imperative cue of at most ten words for the next take."),
  rewrite: z.string().describe("The executive rewrite, as spoken language."),
};

/** Strict schema, used with providers that enforce it while generating. */
export const CoachOutputSchema = z.object(shape);

/**
 * Tolerant schema for providers that only promise "some JSON". It accepts
 * scores as any number or numeric string and lets optional lists be missing;
 * `toCoaching` brings everything back into range.
 */
export const CoachOutputLooseSchema = z.object({
  ...shape,
  bottom_line_sentence: z.coerce.number().nullable().optional().catch(null),
  parts: shape.parts.optional().default([]),
  scores: z.object({
    structure: z.coerce.number(),
    clarity: z.coerce.number(),
    concision: z.coerce.number(),
    presence: z.coerce.number(),
  }),
  fixes: shape.fixes.optional().default([]),
});

export type CoachOutput = z.infer<typeof CoachOutputSchema>;
export type CoachOutputLoose = z.infer<typeof CoachOutputLooseSchema>;

/** JSON Schema of the coach output, for providers that take a schema in the prompt. */
export function coachOutputJsonSchema(): unknown {
  return z.toJSONSchema(CoachOutputSchema);
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.min(5, Math.max(1, Math.round(value)));
}

function tidy(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export interface CoachingContext {
  parts: FrameworkPart[];
  sentenceCount: number;
  provider: string;
  model?: string;
  demo?: boolean;
}

/**
 * Validates and normalises model output into the app's `Coaching` shape:
 * clamps scores, lines the parts up with the structure that was asked for and
 * keeps lengths within what the screens are designed for.
 */
export function toCoaching(output: CoachOutputLoose, context: CoachingContext): Coaching {
  const byKey = new Map(output.parts.map((p) => [p.key.trim().toLowerCase(), p]));
  const frameworkParts = context.parts.map((part) => {
    const found = byKey.get(part.key);
    return {
      key: part.key,
      covered: found ? found.covered : false,
      note: found ? tidy(found.note, 140) : "",
    };
  });

  const index = output.bottom_line_sentence;
  const bottomLineSentence =
    typeof index === "number" && Number.isInteger(index) && index >= 0 && index < Math.max(1, context.sentenceCount)
      ? index
      : null;

  return {
    source: "ai",
    provider: context.provider,
    model: context.model,
    coreMessage: tidy(output.core_message, 280) || null,
    bottomLineFirst: output.bottom_line_first,
    bottomLineSentence,
    frameworkParts,
    scores: {
      structure: clampScore(output.scores.structure),
      clarity: clampScore(output.scores.clarity),
      concision: clampScore(output.scores.concision),
      presence: clampScore(output.scores.presence),
    },
    strength: tidy(output.strength, 320) || null,
    fixes: output.fixes
      .filter((f) => f.issue.trim())
      .slice(0, 3)
      .map((f) => ({ issue: tidy(f.issue, 320), tryInstead: tidy(f.try_instead, 320) })),
    nextFocus: tidy(output.next_focus, 120) || "Say the main point in your first sentence.",
    rewrite: output.rewrite.trim() || null,
    demo: context.demo,
  };
}

/* ------------------------------------------------------------------ */
/* Request validation for POST /api/evaluate                           */
/* ------------------------------------------------------------------ */

const text = (max: number) => z.string().trim().max(max);

export const EvaluateRequestSchema = z.object({
  scenario: z.object({
    title: text(200),
    situation: text(800),
    task: text(800),
    category: z.enum([
      "updates",
      "asks",
      "bad-news",
      "recommendations",
      "pushback",
      "stories",
      "pitches",
      "people",
      "presence",
    ]),
  }),
  frameworkId: z.enum(["bluf", "prep", "star", "wsn", "pyramid", "psb"]),
  round: z.object({
    kind: z.enum(["first", "sharpen", "curveball"]),
    number: z.number().int().min(1).max(10),
    of: z.number().int().min(1).max(10),
    prompt: text(800),
    limitSec: z.number().min(10).max(600),
    targetSec: z.number().min(10).max(600),
  }),
  sentences: z.array(text(1200)).min(1).max(160),
  delivery: z.object({
    wpm: z.number().nullable(),
    fillersPerMin: z.number().nullable(),
    fillerCount: z.number().int().min(0),
    hedgeCount: z.number().int().min(0),
    topFillers: z.array(text(40)).max(6),
    topHedges: z.array(text(40)).max(6),
    speakingSec: z.number().min(0).max(900),
    wordCount: z.number().int().min(0).max(4000),
  }),
  previous: z
    .object({
      coreMessage: text(400).nullable(),
      nextFocus: text(200),
      overall: z.number().nullable(),
    })
    .optional(),
  intendedPoint: text(300).optional(),
  profile: text(600).optional(),
});

/** Upper bound on transcript size accepted for coaching, in characters. */
export const MAX_TRANSCRIPT_CHARS = 12_000;

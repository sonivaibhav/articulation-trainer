import { analyzeDelivery } from "../../src/lib/analysis/delivery";
import { scoreTake, summarizeSession } from "../../src/lib/analysis/score";
import { addDays } from "../../src/lib/dates";
import { partsForRound } from "../../src/lib/frameworks";
import { SCENARIOS, buildPlan } from "../../src/lib/scenarios";
import type { CoachScores, Coaching, RoundPlan, Scenario, SessionRecord, TakeRecord } from "../../src/lib/types";
import { transcriptFrom } from "../unit/helpers";

/**
 * Builds a backup file with a believable history: one session a day, getting
 * steadily better. Transcripts are run through the app's own analysis and
 * scoring, so the file has the shape and the numbers the Export button would
 * write for the same takes.
 */

const SENTENCES = [
  "We need two more engineers to hit the March date.",
  "The audit added a third to the backlog, and the team is at capacity.",
  "With two people for eight weeks we close the gap and keep the launch.",
  "Without them the launch moves to May and the pilot customer waits.",
  "Both hires can come from the platform group, so there is no new budget.",
  "The platform lead has agreed, as long as we return them by June.",
  "I looked at cutting scope instead, and it does not help.",
  "The remaining work is the payment flow, and the pilot cannot run without it.",
  "I also looked at contractors, and they would take four weeks to get access.",
  "So the internal move is the only option that protects the date.",
  "The risk is small, because both engineers built the original service.",
  "Can you approve the two moves this week?",
];

const FILLERS = ["um,", "you know,", "uh,", "like,", "basically,", "um,"];

/** The same message with `fillerCount` filler words worked in at sentence starts and mid-sentence. */
function speech(fillerCount: number): string {
  const sentences = SENTENCES.map((sentence) => sentence.split(" "));
  for (let i = 0; i < fillerCount; i++) {
    const words = sentences[i % sentences.length];
    // First pass lands after the opening words, later passes further in.
    const at = Math.min(words.length - 1, 2 + 3 * Math.floor(i / sentences.length));
    words.splice(at, 0, FILLERS[i % FILLERS.length]);
  }
  return sentences.map((words) => words.join(" ")).join(" ");
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** A coach score from 1 to 5 that rises with `progress` and differs a little by dimension. */
function coachScores(progress: number, lift: number): CoachScores {
  const at = (offset: number) => Math.max(1, Math.min(5, Math.round(lerp(2.3, 4.2, progress) + offset + lift)));
  return { structure: at(0.2), clarity: at(0), concision: at(-0.3), presence: at(-0.1) };
}

function buildTake(input: {
  session: Pick<SessionRecord, "id" | "startedAt">;
  scenario: Scenario;
  round: RoundPlan;
  wpm: number;
  fillerCount: number;
  scores: CoachScores;
}): TakeRecord {
  const { session, scenario, round, wpm, fillerCount, scores } = input;
  const transcript = { ...transcriptFrom(speech(fillerCount), wpm), provider: "fixture", model: "fixture" };
  const { delivery, markers } = analyzeDelivery(transcript);
  const coaching: Coaching = {
    source: "ai",
    provider: "fixture",
    model: "fixture",
    coreMessage: "Two more engineers keep the March launch date.",
    bottomLineFirst: true,
    bottomLineSentence: 0,
    frameworkParts: partsForRound(scenario.framework, round.kind).map((part) => ({
      key: part.key,
      covered: true,
      note: "Clear and in the right place.",
    })),
    scores,
    strength: "You opened with the ask and backed it with one number.",
    fixes: [
      {
        issue: "The cost of saying no came fourth, after the plan.",
        tryInstead: "Put it second: “Without them the launch moves to May.”",
      },
    ],
    nextFocus: "Say what happens without the hires right after the ask.",
    rewrite:
      "We need two more engineers to keep the March date. Without them the launch moves to May. Both can come from the platform group, so there is no new budget. Can you approve the moves this week?",
  };
  return {
    id: `${session.id}-take-${round.index + 1}`,
    sessionId: session.id,
    roundIndex: round.index,
    kind: round.kind,
    title: round.title,
    prompt: round.prompt,
    durationMs: Math.round(transcript.durationSec * 1000),
    mimeType: "audio/webm;codecs=opus",
    sizeBytes: 180_000,
    createdAt: session.startedAt + (round.index + 1) * 150_000,
    status: "done",
    transcript,
    delivery,
    markers,
    coaching,
    score: scoreTake(delivery, scores) ?? undefined,
    // A backup carries the words and the numbers, never the recordings.
    hasAudio: false,
  };
}

export interface Backup {
  app: "upfront";
  version: number;
  exportedAt: string;
  settings: Record<string, unknown>;
  sessions: SessionRecord[];
  takes: TakeRecord[];
}

/**
 * @param lastDay The day of the newest session, as YYYY-MM-DD.
 * @param count How many sessions, one a day, ending on `lastDay`.
 */
export function buildBackup(lastDay: string, count: number): Backup {
  const sessions: SessionRecord[] = [];
  const takes: TakeRecord[] = [];

  for (let i = 0; i < count; i++) {
    const progress = count > 1 ? i / (count - 1) : 1;
    const dateKey = addDays(lastDay, i - (count - 1));
    const [year, month, day] = dateKey.split("-").map(Number);
    // Early afternoon in UTC is the same calendar day across the Americas and Europe.
    const startedAt = Date.UTC(year, month - 1, day, 13, 5);
    const scenario = SCENARIOS[(i * 7) % SCENARIOS.length];
    const plan = buildPlan(scenario, 120);
    const id = `fixture-${dateKey}`;

    const sessionTakes = plan.map((round) =>
      buildTake({
        session: { id, startedAt },
        scenario,
        round,
        // Starts rushed and settles into the target range. Every other day is a touch quicker.
        wpm: Math.round(lerp(182, 151, progress)) + (i % 2 === 0 ? 3 : -2) - round.index * 2,
        fillerCount: Math.max(0, Math.round(lerp(8, 1, progress)) - round.index),
        // The second and third take usually improve on the first.
        scores: coachScores(progress, round.index === 0 ? -0.4 : 0.2),
      }),
    );
    takes.push(...sessionTakes);
    sessions.push({
      id,
      dateKey,
      startedAt,
      completedAt: startedAt + 10 * 60_000,
      scenario,
      plan,
      summary: summarizeSession(sessionTakes),
      focusForNext: sessionTakes[sessionTakes.length - 1].coaching?.nextFocus ?? null,
      demo: false,
    });
  }

  return {
    app: "upfront",
    version: 1,
    exportedAt: new Date(sessions[sessions.length - 1].completedAt ?? 0).toISOString(),
    settings: { profile: "", roundSec: 120, prepSec: 60, categories: [], soundCues: true, audioRetentionDays: 30 },
    sessions,
    takes,
  };
}

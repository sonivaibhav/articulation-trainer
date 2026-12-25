import { analyzeDelivery } from "../analysis/delivery";
import { topLabels } from "../analysis/markers";
import { scoreTake } from "../analysis/score";
import { splitSentences } from "../analysis/text";
import { heuristicCoaching } from "../coach/heuristic";
import type { Coaching, EvaluateRequest, SessionRecord, Settings, TakeError, TakeRecord, TakeStatus } from "../types";
import { ApiError, requestCoaching, requestTranscript } from "./api";
import { getDb } from "./db";
import { getAudio, getSession, getSettings, getTake, listTakes, refreshSessionSummary, updateTake } from "./repo";
import { getServerStatus } from "./status";

/**
 * Turns a saved recording into a reviewed take:
 *
 *   recorded -> transcribing -> transcribed -> coaching -> done
 *
 * The recording is already safe on the device before this starts, so nothing
 * here can lose it. Each step writes its result as soon as it has one, the
 * screens watch the database, and every step can be resumed after a reload or
 * after the connection comes back.
 *
 * Takes are handled one at a time and in order, because the coach is told
 * what the previous take was asked to improve.
 */

type Outcome = "done" | "offline" | "failed";

const PENDING: TakeStatus[] = ["recorded", "transcribing", "transcribed", "coaching"];
const LOCK_NAME = "upfront-pipeline";

const queue: string[] = [];
const queued = new Set<string>();
let running = false;
let waitingForConnection = false;

export function enqueueTake(takeId: string): void {
  if (queued.has(takeId)) return;
  queued.add(takeId);
  queue.push(takeId);
  void drain();
}

/** Picks up takes that were left unfinished, for example after a reload or while offline. */
export async function resumePending(): Promise<void> {
  const pending = await getDb().takes.where("status").anyOf(PENDING).sortBy("createdAt");
  for (const take of pending) enqueueTake(take.id);
}

/**
 * Runs a take again after a failure. When the transcript is already there,
 * only the coaching is redone.
 */
export async function retryTake(takeId: string): Promise<void> {
  const take = await getTake(takeId);
  if (!take) return;
  if (take.transcript && take.delivery) {
    await updateTake(takeId, { status: "transcribed", coaching: undefined, score: undefined, error: undefined });
  } else {
    await updateTake(takeId, { status: "recorded", error: undefined });
  }
  enqueueTake(takeId);
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  try {
    // One browser tab at a time, so two open tabs never pay for the same take twice.
    if (typeof navigator !== "undefined" && navigator.locks?.request) {
      await navigator.locks.request(LOCK_NAME, () => work());
    } else {
      await work();
    }
  } finally {
    running = false;
  }
}

async function work(): Promise<void> {
  while (queue.length > 0) {
    const id = queue[0];
    let outcome: Outcome;
    try {
      outcome = await processTake(id);
    } catch (error) {
      console.error("[pipeline] unexpected failure", error);
      await markFailed(id, "transcribe", "unexpected", "Something went wrong while reviewing this take.").catch(() => {});
      outcome = "failed";
    }
    if (outcome === "offline") {
      waitForConnection();
      return;
    }
    queue.shift();
    queued.delete(id);
  }
}

function waitForConnection(): void {
  if (waitingForConnection || typeof window === "undefined") return;
  waitingForConnection = true;
  const resume = () => {
    waitingForConnection = false;
    window.removeEventListener("online", resume);
    window.clearInterval(timer);
    void drain();
  };
  window.addEventListener("online", resume);
  // "online" is not reliable everywhere, so also look again every so often.
  const timer = window.setInterval(() => {
    if (navigator.onLine) resume();
  }, 20_000);
}

async function markFailed(id: string, stage: TakeError["stage"], code: string, message: string): Promise<void> {
  await updateTake(id, { status: "error", error: { stage, code, message } });
}

function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(500, "unexpected", error instanceof Error ? error.message : "Unexpected error.");
}

/** One more attempt after a short pause for failures that are usually temporary. */
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const failure = asApiError(error);
    if (failure.offline || !failure.retryable) throw failure;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return run();
  }
}

export function buildEvaluateRequest(input: {
  session: SessionRecord;
  take: TakeRecord;
  previous: TakeRecord | undefined;
  settings: Settings;
}): EvaluateRequest {
  const { session, take, previous, settings } = input;
  const round = session.plan[take.roundIndex] ?? session.plan[0];
  const delivery = take.delivery!;
  const sentences = splitSentences(take.transcript!.words).map((s) => s.text);
  const usePrevious = take.kind === "sharpen" && previous?.coaching;

  return {
    scenario: {
      title: session.scenario.title,
      situation: session.scenario.situation,
      task: session.scenario.task,
      category: session.scenario.category,
    },
    frameworkId: session.scenario.framework,
    round: {
      kind: take.kind,
      number: take.roundIndex + 1,
      of: session.plan.length,
      prompt: round.prompt,
      limitSec: round.durationSec,
      targetSec: round.targetSec,
    },
    sentences,
    delivery: {
      wpm: delivery.wpm,
      fillersPerMin: delivery.fillersPerMin,
      fillerCount: delivery.fillerCount,
      hedgeCount: delivery.hedgeCount,
      topFillers: topLabels(delivery.fillerBreakdown, 3),
      topHedges: topLabels(delivery.hedgeBreakdown, 3),
      speakingSec: delivery.speakingSec,
      wordCount: delivery.wordCount,
    },
    ...(usePrevious
      ? {
          previous: {
            coreMessage: previous.coaching!.coreMessage,
            nextFocus: previous.coaching!.nextFocus,
            overall: previous.score?.overall ?? null,
          },
        }
      : {}),
    ...(session.intent && take.kind !== "curveball" ? { intendedPoint: session.intent } : {}),
    ...(settings.profile.trim() ? { profile: settings.profile.trim() } : {}),
  };
}

async function processTake(id: string): Promise<Outcome> {
  let take = await getTake(id);
  if (!take || take.status === "done") return "done";
  const session = await getSession(take.sessionId);
  if (!session) return "done";
  const settings = await getSettings();
  const round = session.plan[take.roundIndex] ?? session.plan[0];

  /* ---- 1. Transcript and delivery ---- */
  if (!take.transcript || !take.delivery) {
    const audio = await getAudio(id);
    if (!audio) {
      await markFailed(id, "transcribe", "no_audio", "The recording is no longer on this device.");
      return "failed";
    }
    await updateTake(id, { status: "transcribing", error: undefined });
    try {
      const transcript = await withRetry(() =>
        requestTranscript({
          audio: audio.data,
          mimeType: audio.mimeType,
          durationMs: take!.durationMs,
          roundKind: take!.kind,
          passcode: settings.passcode,
        }),
      );
      const analysis = analyzeDelivery(transcript, take.durationMs / 1000);
      await updateTake(id, {
        transcript,
        delivery: analysis.delivery,
        markers: analysis.markers,
        status: "transcribed",
      });
    } catch (error) {
      const failure = asApiError(error);
      if (failure.offline) {
        await updateTake(id, { status: "recorded" });
        return "offline";
      }
      await markFailed(id, "transcribe", failure.code, failure.message);
      return "failed";
    }
    take = (await getTake(id))!;
  }

  /* ---- 2. Coaching ---- */
  const delivery = take.delivery!;
  const heuristicInput = {
    delivery,
    sentences: splitSentences(take.transcript!.words),
    kind: take.kind,
    targetSec: round.targetSec,
    limitSec: round.durationSec,
  };

  let coaching: Coaching;
  let coachError: TakeError | undefined;

  const status = delivery.tooShort ? null : await getServerStatus();
  // When the status is unknown, try the AI coach: the server will say if there is none.
  const aiConfigured = status ? status.coach.provider !== "rules" : true;

  if (delivery.tooShort || !aiConfigured) {
    coaching = heuristicCoaching(heuristicInput);
  } else {
    await updateTake(id, { status: "coaching" });
    try {
      const takes = await listTakes(take.sessionId);
      const previous = takes.find((t) => t.roundIndex === take!.roundIndex - 1);
      const request = buildEvaluateRequest({ session, take, previous, settings });
      coaching = await withRetry(() => requestCoaching(request, settings.passcode));
    } catch (error) {
      const failure = asApiError(error);
      if (failure.offline) {
        await updateTake(id, { status: "transcribed" });
        return "offline";
      }
      // Never leave the user without feedback: fall back to the built-in coach
      // and keep the reason, so the screen can offer another try.
      coaching = heuristicCoaching(heuristicInput);
      if (failure.code !== "coach_not_configured") {
        coachError = { stage: "coach", code: failure.code, message: failure.message };
      }
    }
  }

  await updateTake(id, {
    coaching,
    score: scoreTake(delivery, coaching.scores) ?? undefined,
    status: "done",
    error: coachError,
  });
  await refreshSessionSummary(take.sessionId);
  return "done";
}

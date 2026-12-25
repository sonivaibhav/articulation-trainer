"use client";

import { Ring } from "@/components/ui/Ring";
import { formatClock, spokenDuration } from "@/lib/dates";
import { partsForRound } from "@/lib/frameworks";
import type { RoundPlan, SessionRecord } from "@/lib/types";
import { LevelMeter } from "./LevelMeter";

interface RoundStageProps {
  session: SessionRecord;
  round: RoundPlan;
  stage: "starting" | "round" | "saving";
  remainingMs: number | null;
  totalMs: number | null;
  getLevel: () => number;
}

/** A take in progress: the clock, the prompt and the structure to follow. */
export function RoundStage({ session, round, stage, remainingMs, totalMs, getLevel }: RoundStageProps) {
  const recording = stage === "round";
  const limitMs = round.durationSec * 1000;
  const left = recording && remainingMs !== null ? Math.max(0, remainingMs) : limitMs;
  const total = recording && totalMs ? totalMs : limitMs;
  const lastSeconds = recording && left <= 10_000;
  const hasTarget = round.targetSec < round.durationSec;
  const parts = partsForRound(session.scenario.framework, round.kind);
  const pastTarget = recording && hasTarget && total - left >= round.targetSec * 1000;

  return (
    <div className="flex flex-1 flex-col">
      <div className="text-center">
        <p className="text-sm font-medium text-accent-text">
          Take {round.index + 1} of {session.plan.length} · {round.title}
        </p>
        <p className="mx-auto mt-1.5 max-w-sm text-[15px] leading-snug text-muted">{round.instruction}</p>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-surface px-4 py-3.5 text-center">
        <p className="text-xs font-medium text-faint">{round.kind === "curveball" ? "They ask" : "Your task"}</p>
        <p className="mt-1 text-[17px] font-medium leading-snug">{round.prompt}</p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-6">
        <Ring
          progress={left / total}
          size={228}
          stroke={10}
          tone={lastSeconds ? "warn" : "accent"}
          mark={recording && hasTarget ? (round.durationSec - round.targetSec) / round.durationSec : undefined}
        >
          {stage === "starting" ? (
            <p className="text-2xl font-semibold">Get ready</p>
          ) : stage === "saving" ? (
            <p className="text-xl font-semibold">Saving…</p>
          ) : (
            <>
              <p role="timer" aria-label="Time left in this take" className="tnum text-[60px] font-semibold leading-none tracking-tight">
                {formatClock(left / 1000)}
              </p>
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-muted">
                <span className="inline-block size-2 animate-pulse-dot rounded-full bg-bad" aria-hidden />
                Recording
              </p>
            </>
          )}
        </Ring>

        <div className="mt-5 h-7">{recording ? <LevelMeter getLevel={getLevel} active /> : null}</div>

        <p className="mt-2 h-5 text-sm text-muted" aria-live="polite">
          {recording && hasTarget
            ? pastTarget
              ? "Past your target. Land it."
              : `Aim for about ${spokenDuration(round.targetSec)}. The mark on the ring shows where.`
            : lastSeconds
              ? "Wrap up."
              : ""}
        </p>
      </div>

      <ol className="flex flex-wrap justify-center gap-2" aria-label="Structure to follow">
        {parts.map((part, index) => (
          <li
            key={part.key}
            className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm"
          >
            <span className="tnum text-xs font-semibold text-accent-text">{index + 1}</span>
            {part.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

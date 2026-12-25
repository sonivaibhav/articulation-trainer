"use client";

import { AlertTriangle, Check, MicOff } from "lucide-react";
import { useMemo } from "react";
import { Banner } from "@/components/ui/Banner";
import { Card, Eyebrow } from "@/components/ui/Card";
import { splitSentences } from "@/lib/analysis/text";
import { useOnline } from "@/lib/client/hooks";
import { quickCue } from "@/lib/coach/heuristic";
import { formatClock } from "@/lib/dates";
import type { RoundPlan, SessionRecord, TakeRecord } from "@/lib/types";

interface BreatherStageProps {
  session: SessionRecord;
  /** The round that starts next. */
  round: RoundPlan;
  /** The take that was just recorded. Null when the session is being continued. */
  lastTake: TakeRecord | null | undefined;
  remainingMs: number | null;
  totalMs: number | null;
  needsTap: boolean;
  micError: string | null;
}

/** The short break between takes: one thing to change, and what comes next. */
export function BreatherStage({ session, round, lastTake, remainingMs, totalMs, needsTap, micError }: BreatherStageProps) {
  const online = useOnline();
  const cue = useCue(session, lastTake, online);
  const left = remainingMs === null ? null : Math.max(0, remainingMs);

  return (
    <div className="flex flex-1 flex-col animate-fade">
      {lastTake ? (
        <p className="flex items-center gap-2 text-sm font-medium text-muted">
          <span className="grid size-5 place-items-center rounded-full bg-good-soft">
            <Check size={13} strokeWidth={3} className="text-good" aria-hidden />
          </span>
          Take {lastTake.roundIndex + 1} saved
        </p>
      ) : (
        <p className="text-sm font-medium text-muted">Picking up where you left off</p>
      )}

      {lastTake && (
        <Card className="mt-4">
          <Eyebrow>{cue.label}</Eyebrow>
          {cue.text ? (
            <p key={cue.text} className="mt-2 animate-fade text-[22px] font-semibold leading-snug tracking-tight">
              {cue.text}
            </p>
          ) : (
            <div className="mt-3 space-y-2" role="status" aria-label="Listening back to your take">
              <div className="h-5 w-4/5 animate-pulse rounded-md bg-surface-2" />
              <div className="h-5 w-3/5 animate-pulse rounded-md bg-surface-2" />
            </div>
          )}
          {cue.stats && <p className="tnum mt-3 text-sm text-muted">{cue.stats}</p>}
        </Card>
      )}

      <Card className="mt-3">
        <Eyebrow>
          Next · Take {round.index + 1} of {session.plan.length}
        </Eyebrow>
        <p className="mt-2 text-lg font-semibold leading-snug">{round.title}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-muted">{round.instruction}</p>
        {round.kind === "curveball" && (
          <div className="mt-4 rounded-2xl bg-accent-soft p-4">
            <p className="text-xs font-medium text-muted">They ask</p>
            <p className="mt-1 text-[19px] font-semibold leading-snug">{round.prompt}</p>
          </div>
        )}
      </Card>

      {needsTap && (
        <Banner tone="warn" className="mt-3" icon={<MicOff size={18} aria-hidden />} title="The microphone was interrupted">
          What you had recorded is saved. Tap the button when you are ready for the next take.
        </Banner>
      )}
      {micError && (
        <Banner tone="bad" className="mt-3" icon={<AlertTriangle size={18} aria-hidden />} title="Microphone problem">
          {micError}
        </Banner>
      )}

      {left !== null && totalMs ? (
        <div className="mt-auto pt-6">
          <div className="flex items-baseline justify-between text-sm text-muted">
            <span>Next take starts in</span>
            <span role="timer" aria-label="Break time left" className="tnum text-lg font-semibold text-ink">
              {formatClock(left / 1000)}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent-soft" aria-hidden>
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200 ease-linear"
              style={{ width: `${(left / totalMs) * 100}%` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface Cue {
  label: string;
  /** Null while the take is still being transcribed. */
  text: string | null;
  stats: string | null;
}

/** The advice that fits every take, for when this one could not be looked at yet. */
const FALLBACK_CUE = "Say your point in the first sentence.";

/**
 * The cue for the next take. The measured cue shows as soon as the transcript
 * is back, and the coach's cue replaces it if it arrives in time.
 */
function useCue(session: SessionRecord, take: TakeRecord | null | undefined, online: boolean): Cue {
  return useMemo(() => {
    if (!take) return { label: "One thing for the next take", text: null, stats: null };
    const round = session.plan[take.roundIndex] ?? session.plan[0];

    if (take.status === "error") {
      return {
        label: "One thing for the next take",
        text: FALLBACK_CUE,
        stats: "This take could not be reviewed yet. You can retry it in the review.",
      };
    }
    if (!take.transcript || !take.delivery) {
      // Without a connection the review has to wait. Say so instead of looking busy.
      if (!online) {
        return {
          label: "One thing for the next take",
          text: FALLBACK_CUE,
          stats: "You are offline. This take is saved and will be reviewed when you are back online.",
        };
      }
      return { label: "Listening back to your take", text: null, stats: null };
    }

    const { delivery } = take;
    const stats =
      take.transcript.demo || delivery.tooShort
        ? null
        : [
            delivery.wpm !== null ? `${delivery.wpm} words a minute` : null,
            `${delivery.fillerCount} filler ${delivery.fillerCount === 1 ? "word" : "words"}`,
          ]
            .filter(Boolean)
            .join(" · ");

    if (take.coaching?.source === "ai") {
      return { label: "From your coach, for the next take", text: take.coaching.nextFocus, stats };
    }
    const text = quickCue({
      delivery,
      sentences: splitSentences(take.transcript.words),
      kind: take.kind,
      targetSec: round.targetSec,
      limitSec: round.durationSec,
    });
    return { label: "One thing for the next take", text, stats };
  }, [session, take, online]);
}

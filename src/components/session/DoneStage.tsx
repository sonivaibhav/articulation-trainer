"use client";

import { Flame, Target } from "lucide-react";
import Link from "next/link";
import { WeekStrip } from "@/components/home/WeekStrip";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useSessions, useTodayKey } from "@/lib/client/hooks";
import { computeStreak, milestoneReached, nextMilestone, recentDays } from "@/lib/streaks";
import type { SessionRecord } from "@/lib/types";
import { Confetti } from "./Confetti";

interface DoneStageProps {
  session: SessionRecord;
  onHome: () => void;
}

function streakLine(current: number): string {
  if (current <= 1) return "The streak starts here. Come back tomorrow to make it two.";
  const milestone = milestoneReached(current);
  if (milestone) return `${milestone} days in a row. That is a milestone.`;
  const next = nextMilestone(current);
  const togo = next - current;
  return `${togo} more ${togo === 1 ? "day" : "days"} to reach ${next}.`;
}

/** The end of a session: the streak, the score and the one thing to carry forward. */
export function DoneStage({ session, onHome }: DoneStageProps) {
  const sessions = useSessions();
  const todayKey = useTodayKey();
  const completedDays = (sessions ?? []).filter((s) => s.completedAt !== null).map((s) => s.dateKey);
  // The session that just ended counts even if the list has not caught up yet.
  const days = [...completedDays, session.dateKey];
  const streak = computeStreak(days, todayKey || session.dateKey);
  const week = recentDays(days, todayKey || session.dateKey);
  const summary = session.summary;
  const improved =
    summary && summary.firstScore !== null && summary.bestScore !== null && summary.bestScore > summary.firstScore
      ? summary.bestScore - summary.firstScore
      : null;

  return (
    <div className="relative flex flex-1 flex-col">
      <Confetti />
      <div className="animate-pop pt-6 text-center">
        <p className="text-sm font-medium text-accent-text">Session complete</p>
        <p className="mt-5 flex items-center justify-center gap-3">
          <Flame size={40} className="text-warn" aria-hidden />
          <span className="text-[72px] font-semibold leading-none tracking-tight">{streak.current}</span>
        </p>
        <p className="mt-2 text-lg font-semibold">day streak</p>
        <p className="mx-auto mt-1.5 max-w-xs text-[15px] leading-relaxed text-muted">{streakLine(streak.current)}</p>
      </div>

      <Card className="mt-7 animate-rise" tight>
        <WeekStrip days={week} />
      </Card>

      {summary && summary.overall !== null && (
        <Card className="mt-3 animate-rise" tight>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-muted">
                {summary.deliveryOnly ? "Session score, delivery only" : "Session score"}
              </p>
              <p className="mt-1 text-[26px] font-semibold leading-none tracking-tight">
                {summary.overall}
                <span className="ml-1 text-sm font-medium text-muted">out of 100</span>
              </p>
            </div>
            {improved !== null && (
              <p className="max-w-[9.5rem] text-right text-sm leading-snug text-muted">
                Up <span className="font-semibold text-ink">{improved}</span> from your first take to your best
              </p>
            )}
          </div>
        </Card>
      )}

      {session.focusForNext && (
        <div className="mt-3 flex animate-rise items-start gap-3 rounded-card border border-line bg-accent-soft p-4">
          <Target size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden />
          <div>
            <p className="text-xs font-medium text-muted">Carry into your next session</p>
            <p className="mt-0.5 text-[17px] font-semibold leading-snug">{session.focusForNext}</p>
          </div>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-8">
        <Button size="lg" className="w-full" onClick={onHome}>
          Done
        </Button>
        <Link href={`/history?s=${session.id}`} replace className={buttonClass("ghost", "md", "w-full")}>
          See the full review again
        </Link>
      </div>
    </div>
  );
}

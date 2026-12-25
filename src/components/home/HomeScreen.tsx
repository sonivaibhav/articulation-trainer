"use client";

import { ArrowRight, Check, Flame, PencilLine, Play, Shuffle, Target } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card, Eyebrow } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Logo } from "@/components/ui/Logo";
import { KV } from "@/lib/client/db";
import {
  useGreeting,
  useOnline,
  useResumable,
  useServerStatus,
  useSessions,
  useSettings,
  useStored,
  useTodayKey,
} from "@/lib/client/hooks";
import { createSession, deleteEmptySessions, deleteSession, setValue } from "@/lib/client/repo";
import { parseDateKey } from "@/lib/dates";
import { getFramework } from "@/lib/frameworks";
import { CATEGORY_LABELS, buildPlan, makeCustomScenario, pickScenario, sessionLengthSec } from "@/lib/scenarios";
import { computeStreak, nextMilestone, recentDays } from "@/lib/streaks";
import type { FrameworkId, Scenario } from "@/lib/types";
import { CustomTopicForm } from "./CustomTopicForm";
import { HowItWorks } from "./HowItWorks";
import { InstallHint } from "./InstallHint";
import { Notices } from "./Notices";
import { StatsRow } from "./StatsRow";
import { WeekStrip } from "./WeekStrip";

interface ShuffleState {
  dateKey: string;
  salt: number;
}

function streakLine(current: number, doneToday: boolean, atRisk: boolean): string {
  if (current === 0) return doneToday ? "" : "Do today's session to start a streak.";
  if (atRisk) return `${current}-day streak. Practise today to keep it alive.`;
  const next = nextMilestone(current);
  const togo = next - current;
  return `${current}-day streak. ${togo} more ${togo === 1 ? "day" : "days"} to reach ${next}.`;
}

export function HomeScreen() {
  const router = useRouter();
  const sessions = useSessions();
  const settings = useSettings();
  const status = useServerStatus();
  const todayKey = useTodayKey();
  const greetingText = useGreeting();
  const online = useOnline();
  const resumable = useResumable(todayKey);
  const shuffle = useStored<ShuffleState | null>(KV.shuffle, null);
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Sessions that were opened but never recorded anything are not worth keeping.
  useEffect(() => {
    void deleteEmptySessions().catch(() => {});
  }, []);

  if (sessions === undefined || settings === undefined || resumable === undefined || shuffle === undefined || !todayKey) {
    return <HomeSkeleton />;
  }

  const completed = sessions.filter((s) => s.completedAt !== null);
  const completedDays = completed.map((s) => s.dateKey);
  const streak = computeStreak(completedDays, todayKey);
  const week = recentDays(completedDays, todayKey);
  const doneToday = completed.find((s) => s.dateKey === todayKey) ?? null;
  const lastFocus = completed.find((s) => s.focusForNext)?.focusForNext ?? null;

  const salt = shuffle && shuffle.dateKey === todayKey ? shuffle.salt : 0;
  // A session that is open right now must not change today's pick, so only
  // finished sessions and earlier days count as "recently used".
  const settled = sessions.filter((s) => s.completedAt !== null || s.dateKey !== todayKey);
  const scenario = pickScenario({
    dateKey: todayKey,
    recentIds: [...new Set(settled.map((s) => s.scenario.id))].slice(0, 30),
    categories: settings.categories,
    salt,
  });
  const framework = getFramework(scenario.framework);
  const minutes = Math.round(sessionLengthSec(settings.prepSec, settings.roundSec) / 60);

  const start = async (chosen: Scenario) => {
    // A ref, because two quick taps arrive before the state has updated.
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      const session = await createSession({
        scenario: chosen,
        plan: buildPlan(chosen, settings.roundSec),
        demo: status?.demo ?? false,
      });
      setCustomOpen(false);
      router.push(`/session?run=${session.id}`);
    } finally {
      starting.current = false;
      setBusy(false);
    }
  };

  const startCustom = (topic: string, frameworkId: FrameworkId) =>
    void start(makeCustomScenario(topic, frameworkId, todayKey));

  const reshuffle = () => void setValue(KV.shuffle, { dateKey: todayKey, salt: salt + 1 } satisfies ShuffleState);

  const dateLine = parseDateKey(todayKey).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-6 pb-4">
      <header className="flex items-center justify-between pt-1">
        <Logo />
        <p className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold">
          <Flame size={16} className={streak.current > 0 ? "text-warn" : "text-faint"} aria-hidden />
          <span aria-hidden>{streak.current}</span>
          <span className="sr-only">{streak.current}-day streak</span>
        </p>
      </header>

      <div>
        <p className="text-sm text-muted">{dateLine}</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-tight">{greetingText}</h1>
      </div>

      <Notices status={status} online={online} />

      {resumable ? (
        <Card className="animate-rise">
          <Eyebrow>Unfinished session</Eyebrow>
          <p className="mt-2 text-xl font-semibold leading-snug tracking-tight">{resumable.session.scenario.title}</p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
            {resumable.rounds >= resumable.session.plan.length
              ? "All takes are recorded. Your review is waiting."
              : `Take ${resumable.rounds + 1} of ${resumable.session.plan.length} is next. Your earlier takes are saved.`}
          </p>
          <Link href={`/session?run=${resumable.session.id}`} className={buttonClass("primary", "lg", "mt-5 w-full")}>
            <Play size={18} fill="currentColor" aria-hidden />
            Continue session
          </Link>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setConfirmDiscard(true)}>
            Discard it and start fresh
          </Button>
        </Card>
      ) : doneToday ? (
        <Card className="animate-rise">
          <div className="flex items-center justify-between gap-3">
            <Eyebrow>Today</Eyebrow>
            <Chip tone="good">
              <Check size={13} strokeWidth={3} aria-hidden />
              Done
            </Chip>
          </div>
          <p className="mt-2 text-xl font-semibold leading-snug tracking-tight">{doneToday.scenario.title}</p>
          {doneToday.summary?.overall != null && (
            <p className="mt-1.5 text-[15px] text-muted">
              Session score <span className="font-semibold text-ink">{doneToday.summary.overall}</span> out of 100
              {doneToday.summary.deliveryOnly ? ", delivery only" : ""}
            </p>
          )}
          {doneToday.focusForNext && <FocusStrip label="Carry into tomorrow" text={doneToday.focusForNext} />}
          <Link href={`/history?s=${doneToday.id}`} className={buttonClass("secondary", "lg", "mt-5 w-full")}>
            Review today&apos;s session
            <ArrowRight size={18} aria-hidden />
          </Link>
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm text-muted">Want another round?</p>
            <p className="mt-1 font-medium leading-snug">{scenario.title}</p>
            <Button variant="secondary" className="mt-3 w-full" disabled={busy} onClick={() => void start(scenario)}>
              Practise again
            </Button>
            <div className="mt-2 flex gap-2">
              <Button variant="ghost" size="sm" className="h-10 flex-1 whitespace-nowrap" onClick={reshuffle}>
                <Shuffle size={15} aria-hidden />
                Another one
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-10 flex-1 whitespace-nowrap"
                onClick={() => setCustomOpen((open) => !open)}
                aria-expanded={customOpen}
              >
                <PencilLine size={15} aria-hidden />
                My own topic
              </Button>
            </div>
            {customOpen && <CustomTopicForm busy={busy} onStart={startCustom} onCancel={() => setCustomOpen(false)} />}
          </div>
        </Card>
      ) : (
        <Card className="animate-rise">
          <div className="flex items-center justify-between gap-3">
            <Eyebrow>Today&apos;s session</Eyebrow>
            <span className="text-xs font-medium text-muted">{minutes} minutes</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip tone="accent">{CATEGORY_LABELS[scenario.category]}</Chip>
            <Chip>{framework.name}</Chip>
          </div>
          <p key={scenario.id} className="mt-3 animate-fade text-[22px] font-semibold leading-snug tracking-tight">
            {scenario.title}
          </p>
          {lastFocus && <FocusStrip label="Your focus from last time" text={lastFocus} />}
          <Button size="lg" className="mt-5 w-full" disabled={busy} onClick={() => void start(scenario)}>
            <Play size={18} fill="currentColor" aria-hidden />
            Start session
          </Button>
          <div className="mt-2 flex gap-2">
            <Button variant="ghost" size="sm" className="h-10 flex-1 whitespace-nowrap" onClick={reshuffle}>
              <Shuffle size={15} aria-hidden />
              Another one
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-10 flex-1 whitespace-nowrap"
              onClick={() => setCustomOpen((open) => !open)}
              aria-expanded={customOpen}
            >
              <PencilLine size={15} aria-hidden />
              My own topic
            </Button>
          </div>
          {customOpen && <CustomTopicForm busy={busy} onStart={startCustom} onCancel={() => setCustomOpen(false)} />}
        </Card>
      )}

      <Card tight>
        <WeekStrip days={week} />
        {streakLine(streak.current, streak.doneToday, streak.atRisk) && (
          <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
            {streakLine(streak.current, streak.doneToday, streak.atRisk)}
          </p>
        )}
      </Card>

      {completed.length > 0 && <InstallHint />}

      {completed.length === 0 ? <HowItWorks /> : <StatsRow sessions={sessions} />}

      <ConfirmDialog
        open={confirmDiscard}
        title="Discard this session?"
        confirmLabel="Discard"
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          if (resumable) void deleteSession(resumable.session.id);
        }}
      >
        Its recordings and their reviews are deleted from this device.
      </ConfirmDialog>
    </div>
  );
}

function FocusStrip({ label, text }: { label: string; text: string }) {
  return (
    <div className="mt-4 flex items-start gap-3 rounded-2xl bg-accent-soft p-3.5">
      <Target size={17} className="mt-0.5 shrink-0 text-accent-text" aria-hidden />
      <div>
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-0.5 font-medium leading-snug">{text}</p>
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-6 pt-1" aria-busy="true" aria-label="Loading">
      <div className="flex items-center justify-between">
        <Logo />
        <div className="h-9 w-14 rounded-full bg-surface-2" />
      </div>
      <div className="space-y-2">
        <div className="h-4 w-36 rounded bg-surface-2" />
        <div className="h-8 w-48 rounded bg-surface-2" />
      </div>
      <div className="h-64 rounded-card border border-line bg-surface" />
      <div className="h-24 rounded-card border border-line bg-surface" />
    </div>
  );
}

"use client";

import { Loader2, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useServerStatus, useSession, useSettings, useTake, useTakes } from "@/lib/client/hooks";
import { SessionController, type Stage } from "@/lib/client/sessionController";
import { BREATHER_SEC, REVIEW_SEC } from "@/lib/scenarios";
import type { SessionRecord, Settings, TakeRecord } from "@/lib/types";
import { BreatherStage } from "./BreatherStage";
import { DoneStage } from "./DoneStage";
import { Preflight } from "./Preflight";
import { PrepStage } from "./PrepStage";
import { ReviewStage } from "./ReviewStage";
import { RoundStage } from "./RoundStage";
import { SessionChrome } from "./SessionChrome";

/** Loads a session from the device and runs it. */
export function SessionRunner({ sessionId }: { sessionId: string }) {
  const session = useSession(sessionId);
  const takes = useTakes(sessionId);
  const settings = useSettings();

  if (session === undefined || takes === undefined || settings === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading your session">
        <Loader2 className="animate-spin text-accent" size={28} aria-hidden />
      </div>
    );
  }

  if (session === null) {
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">This session is not on this device</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          It may have been deleted, or it was started in another browser.
        </p>
        <Link href="/" replace className={buttonClass("primary", "lg", "mt-6 w-full")}>
          Back to today
        </Link>
      </div>
    );
  }

  return <ActiveSession key={session.id} session={session} takes={takes} settings={settings} />;
}

const IN_PROGRESS: Stage[] = ["prep", "starting", "round", "saving", "breather"];
/** How long a take must have run before it can be ended by hand. */
const FINISH_GUARD_MS = 3000;
/** How long the break must have run before it can be skipped. */
const START_GUARD_MS = 1200;

/** How many rounds already have a take. */
function recordedRounds(takes: TakeRecord[]): number {
  return takes.reduce((count, take) => Math.max(count, take.roundIndex + 1), 0);
}

function ActiveSession({ session, takes, settings }: { session: SessionRecord; takes: TakeRecord[]; settings: Settings }) {
  const router = useRouter();
  const [controller] = useState(
    () =>
      new SessionController(session, {
        soundCues: settings.soundCues,
        prepSec: settings.prepSec,
        nextRound: recordedRounds(takes),
      }),
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const status = useServerStatus();
  const lastTake = useTake(state.lastTakeId);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    controller.attach();
    return () => controller.detach();
  }, [controller]);

  const inProgress = IN_PROGRESS.includes(state.stage);

  // Ask before a reload or a closed tab throws away a take that is being recorded.
  useEffect(() => {
    if (!inProgress) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [inProgress]);

  const goHome = () => router.replace("/");
  // The button at the bottom changes its meaning from one stage to the next.
  // A short pause before it reacts keeps a double tap from ending a take that
  // has only just begun, or from skipping the break.
  const elapsedMs = state.totalMs !== null && state.remainingMs !== null ? state.totalMs - state.remainingMs : 0;
  const canFinishTake = state.stage === "round" && elapsedMs >= FINISH_GUARD_MS;
  const canStartNow = !state.opening && (state.needsTap || elapsedMs >= START_GUARD_MS);
  const round = session.plan[state.roundIndex] ?? session.plan[0];
  const totalSec =
    settings.prepSec +
    session.plan.reduce((sum, r) => sum + r.durationSec, 0) +
    BREATHER_SEC * (session.plan.length - 1) +
    REVIEW_SEC;

  let step: number | null = null;
  if (state.stage === "prep") step = 0;
  else if (state.stage === "review") step = session.plan.length + 1;
  else if (inProgress) step = state.roundIndex + 1;

  let footer: React.ReactNode = null;
  if (state.stage === "prep") {
    footer = (
      <Button size="lg" className="w-full" onClick={() => controller.ready()}>
        I am ready, start take 1
      </Button>
    );
  } else if (state.stage === "starting" || state.stage === "round" || state.stage === "saving") {
    footer = (
      <Button
        size="lg"
        variant="secondary"
        className="w-full"
        disabled={!canFinishTake}
        onClick={() => controller.done()}
      >
        <Square size={16} fill="currentColor" aria-hidden />
        I am done
      </Button>
    );
  } else if (state.stage === "breather") {
    footer = (
      <Button size="lg" className="w-full" disabled={!canStartNow} onClick={() => void controller.startNow()}>
        {state.opening ? "Waiting for the microphone…" : state.needsTap ? `Continue with take ${round.index + 1}` : "Start now"}
      </Button>
    );
  } else if (state.stage === "review") {
    footer = (
      <Button size="lg" className="w-full" onClick={() => controller.finishReview()}>
        Finish session
      </Button>
    );
  }

  return (
    <>
      <SessionChrome
        step={step}
        closeLabel={inProgress ? "End session" : "Close"}
        onClose={() => (inProgress ? setConfirmLeave(true) : goHome())}
        footer={footer}
      >
        {state.stage === "preflight" && (
          <Preflight
            session={session}
            nextRound={state.roundIndex}
            totalMinutes={Math.round(totalSec / 60)}
            opening={state.opening}
            micError={state.micError}
            demo={status ? status.demo : Boolean(session.demo)}
            onStart={() => void controller.start()}
          />
        )}
        {state.stage === "prep" && (
          <PrepStage
            session={session}
            remainingMs={state.remainingMs ?? 0}
            totalMs={state.totalMs ?? 1}
            onIntent={(text) => controller.setIntent(text)}
          />
        )}
        {(state.stage === "starting" || state.stage === "round" || state.stage === "saving") && (
          <RoundStage
            session={session}
            round={round}
            stage={state.stage}
            remainingMs={state.remainingMs}
            totalMs={state.totalMs}
            getLevel={controller.level}
          />
        )}
        {state.stage === "breather" && (
          <BreatherStage
            session={session}
            round={round}
            lastTake={lastTake}
            remainingMs={state.remainingMs}
            totalMs={state.totalMs}
            needsTap={state.needsTap}
            micError={state.micError}
          />
        )}
        {state.stage === "review" && (
          <ReviewStage session={session} takes={takes} remainingMs={state.remainingMs} reviewOver={state.reviewOver} />
        )}
        {state.stage === "done" && <DoneStage session={session} onHome={goHome} />}
      </SessionChrome>

      <ConfirmDialog
        open={confirmLeave}
        title="End this session?"
        confirmLabel="End session"
        cancelLabel="Keep going"
        danger
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          goHome();
        }}
      >
        The take you are recording now will be lost. Takes you have finished are saved, and you can pick the session up
        again from the home screen.
      </ConfirmDialog>
    </>
  );
}

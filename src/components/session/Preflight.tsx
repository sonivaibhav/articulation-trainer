import { AlertTriangle, Headphones, Lock, Mic, Timer } from "lucide-react";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { getFramework } from "@/lib/frameworks";
import { CATEGORY_LABELS } from "@/lib/scenarios";
import type { SessionRecord } from "@/lib/types";

interface PreflightProps {
  session: SessionRecord;
  /** Index of the next round to record. Above zero means the session is being continued. */
  nextRound: number;
  totalMinutes: number;
  opening: boolean;
  micError: string | null;
  demo: boolean;
  onStart: () => void;
}

/** The screen before the clock starts. Its button is the tap that asks for the microphone. */
export function Preflight({ session, nextRound, totalMinutes, opening, micError, demo, onStart }: PreflightProps) {
  const framework = getFramework(session.scenario.framework);
  const resuming = nextRound > 0;

  return (
    <div className="flex flex-1 flex-col">
      <div className="animate-rise pt-4">
        <p className="text-sm font-medium text-accent-text">{resuming ? "Welcome back" : "Today's session"}</p>
        <h1 className="mt-2 text-[32px] font-semibold leading-[1.1] tracking-tight">
          {resuming ? `Pick up at take ${nextRound + 1} of ${session.plan.length}.` : `${totalMinutes} minutes. Out loud.`}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          {resuming
            ? "Your earlier takes are saved. The clock starts again when you tap the button."
            : "One minute to prepare, three timed takes, then your review. The clock starts when you tap the button."}
        </p>
      </div>

      <Card className="mt-6 animate-rise">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="accent">{session.scenario.custom ? "Your topic" : CATEGORY_LABELS[session.scenario.category]}</Chip>
          <Chip>{framework.name}</Chip>
        </div>
        <p className="mt-3 text-lg font-semibold leading-snug">{session.scenario.title}</p>
        <p className="mt-1 text-sm text-muted">You will see the full brief when the preparation minute starts.</p>
      </Card>

      <ul className="mt-6 space-y-3.5 text-[15px] text-muted">
        <li className="flex items-center gap-3">
          <Headphones size={18} className="shrink-0 text-accent-text" aria-hidden />
          Find a spot where you can speak at full voice.
        </li>
        <li className="flex items-center gap-3">
          <Timer size={18} className="shrink-0 text-accent-text" aria-hidden />
          Each take stops by itself. You can also finish early.
        </li>
        <li className="flex items-center gap-3">
          <Lock size={18} className="shrink-0 text-accent-text" aria-hidden />
          Your recordings are stored on this device only.
        </li>
      </ul>

      {demo && (
        <Banner tone="info" className="mt-6" title="Demo mode">
          No speech-to-text service is connected yet, so the review will show a sample transcript and sample coaching.
          Recording and playback are real.
        </Banner>
      )}

      {micError && (
        <Banner tone="bad" className="mt-6" icon={<AlertTriangle size={18} aria-hidden />} title="Microphone problem">
          {micError}
        </Banner>
      )}

      <div className="mt-auto pt-8">
        <Button size="lg" className="w-full" onClick={onStart} disabled={opening}>
          <Mic size={20} aria-hidden />
          {opening ? "Waiting for the microphone…" : resuming ? "Continue session" : "Start session"}
        </Button>
        <p className="mt-3 text-center text-xs text-faint">Your browser will ask to use the microphone.</p>
      </div>
    </div>
  );
}

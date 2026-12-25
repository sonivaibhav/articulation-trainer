"use client";

import { AlertTriangle, Loader2, RefreshCw, Target, WifiOff } from "lucide-react";
import { useState } from "react";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow } from "@/components/ui/Card";
import { useOnline } from "@/lib/client/hooks";
import { retryTake } from "@/lib/client/pipeline";
import { partsForRound } from "@/lib/frameworks";
import type { SessionRecord, TakeRecord } from "@/lib/types";
import { AudioPlayer, type SeekRequest } from "./AudioPlayer";
import { CoachNotes, StructurePanel } from "./CoachNotes";
import { DeliveryPanel } from "./DeliveryPanel";
import { RewriteCard } from "./RewriteCard";
import { TranscriptView } from "./TranscriptView";

interface TakeReviewProps {
  session: SessionRecord;
  take: TakeRecord;
}

const WORKING: Record<string, string> = {
  recorded: "Waiting to transcribe your take…",
  transcribing: "Transcribing your take…",
  transcribed: "The coach is up next…",
  coaching: "The coach is reviewing your take…",
};

/** Everything about one take: playback, coaching, rewrite, transcript and measurements. */
export function TakeReview({ session, take }: TakeReviewProps) {
  const [seek, setSeek] = useState<SeekRequest | null>(null);
  const online = useOnline();
  const round = session.plan[take.roundIndex] ?? session.plan[0];
  const parts = partsForRound(session.scenario.framework, take.kind);
  const working = take.status !== "done" && take.status !== "error";
  const failedTranscript = take.status === "error";
  const coaching = take.coaching;
  const isDemo = Boolean(take.transcript?.demo);

  return (
    <div className="space-y-4">
      {coaching && take.status === "done" && (
        <div className="flex items-start gap-3 rounded-card border border-line bg-accent-soft p-4">
          <Target size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden />
          <div>
            <p className="text-xs font-medium text-muted">
              {take.roundIndex < session.plan.length - 1 ? "Carry into the next take" : "Carry into your next session"}
            </p>
            <p className="mt-0.5 text-[17px] font-semibold leading-snug text-ink">{coaching.nextFocus}</p>
          </div>
        </div>
      )}

      <AudioPlayer
        takeId={take.id}
        durationMs={take.durationMs}
        hasAudio={take.hasAudio}
        seek={seek}
        label={`take ${take.roundIndex + 1}`}
      />

      {working && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-sm text-muted"
        >
          {online ? (
            <Loader2 size={16} className="shrink-0 animate-spin text-accent" aria-hidden />
          ) : (
            <WifiOff size={16} className="shrink-0 text-warn" aria-hidden />
          )}
          {online
            ? WORKING[take.status]
            : "You are offline. Your recording is saved and will be reviewed when you are back online."}
        </div>
      )}

      {failedTranscript && take.error && (
        <Banner
          tone="bad"
          icon={<AlertTriangle size={18} aria-hidden />}
          title="This take could not be reviewed"
          action={
            <Button size="sm" variant="secondary" onClick={() => void retryTake(take.id)}>
              <RefreshCw size={14} aria-hidden /> Try again
            </Button>
          }
        >
          {take.error.message} Your recording is safe on this device.
        </Banner>
      )}

      {coaching && (
        <Card>
          <CoachNotes
            coaching={coaching}
            error={take.error?.stage === "coach" ? take.error : undefined}
            onRetry={() => void retryTake(take.id)}
          />
        </Card>
      )}

      {coaching?.rewrite && (
        <Card>
          <Eyebrow>Executive rewrite</Eyebrow>
          <p className="mb-3 mt-1 text-sm text-muted">Your message, the way a well-prepared senior speaker would say it.</p>
          <RewriteCard rewrite={coaching.rewrite} />
        </Card>
      )}

      {take.transcript && (
        <Card>
          <div className="mb-3 flex items-center justify-between gap-3">
            <Eyebrow>What you said</Eyebrow>
            {isDemo && <span className="text-xs text-muted">Sample text, not your words</span>}
          </div>
          <TranscriptView
            transcript={take.transcript}
            markers={take.markers ?? []}
            bottomLineSentence={coaching?.bottomLineSentence ?? null}
            onSeek={take.hasAudio && !isDemo ? (sec) => setSeek({ sec, nonce: Date.now() }) : undefined}
          />
        </Card>
      )}

      {take.delivery && (
        <Card>
          <Eyebrow className="mb-3">Delivery</Eyebrow>
          <DeliveryPanel
            delivery={take.delivery}
            kind={take.kind}
            targetSec={round.targetSec}
            limitSec={round.durationSec}
          />
        </Card>
      )}

      {coaching && (coaching.frameworkParts.length > 0 || coaching.scores) && (
        <Card>
          <Eyebrow className="mb-3">Structure and message</Eyebrow>
          <StructurePanel coaching={coaching} parts={parts} />
        </Card>
      )}
    </div>
  );
}

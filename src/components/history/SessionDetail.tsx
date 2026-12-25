"use client";

import { ChevronLeft, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SessionReview } from "@/components/review/SessionReview";
import { Button, buttonClass } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useSession, useTakes, useTodayKey } from "@/lib/client/hooks";
import { deleteSession } from "@/lib/client/repo";
import { friendlyDate } from "@/lib/dates";
import { getFramework } from "@/lib/frameworks";
import { CATEGORY_LABELS } from "@/lib/scenarios";

/** One past session with everything the review showed at the time. */
export function SessionDetail({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const session = useSession(sessionId);
  const takes = useTakes(sessionId);
  const todayKey = useTodayKey();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const back = (
    <Link href="/history" className="-ml-2 inline-flex h-10 items-center gap-1 rounded-xl px-2 text-sm font-medium text-muted hover:text-ink">
      <ChevronLeft size={18} aria-hidden />
      Progress
    </Link>
  );

  if (session === undefined || takes === undefined || !todayKey) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading">
        {back}
        <div className="h-8 w-2/3 rounded bg-surface-2" />
        <div className="h-64 rounded-card border border-line bg-surface" />
      </div>
    );
  }

  if (session === null) {
    return (
      <div>
        {back}
        <h1 className="mt-4 text-xl font-semibold">This session is not on this device</h1>
        <p className="mt-2 text-[15px] text-muted">It may have been deleted.</p>
      </div>
    );
  }

  const framework = getFramework(session.scenario.framework);
  const started = new Date(session.startedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const unfinished = session.completedAt === null;

  return (
    <div className="pb-4">
      {back}
      <p className="mt-3 text-sm text-muted">
        {friendlyDate(session.dateKey, todayKey)} at {started}
      </p>
      <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{session.scenario.title}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <Chip tone="accent">{session.scenario.custom ? "Your topic" : CATEGORY_LABELS[session.scenario.category]}</Chip>
        <Chip>{framework.name}</Chip>
        {unfinished && <Chip tone="warn">Unfinished</Chip>}
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">{session.scenario.situation}</p>
      <p className="mt-2 text-[15px] font-medium leading-relaxed">{session.scenario.task}</p>
      {session.intent && (
        <p className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm leading-relaxed">
          <span className="text-muted">The point you set out to make: </span>
          {session.intent}
        </p>
      )}

      {unfinished && session.dateKey === todayKey && (
        <Link href={`/session?run=${session.id}`} className={buttonClass("primary", "lg", "mt-5 w-full")}>
          <Play size={18} fill="currentColor" aria-hidden />
          Continue this session
        </Link>
      )}

      <div className="mt-6">
        <SessionReview session={session} takes={takes} />
      </div>

      <div className="mt-8 border-t border-line pt-5">
        <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} aria-hidden />
          Delete this session
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this session?"
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteSession(session.id).then(() => router.replace("/history"));
        }}
      >
        Its recordings, transcripts and coaching are removed from this device. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

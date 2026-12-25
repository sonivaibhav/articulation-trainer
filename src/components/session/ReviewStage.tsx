import { Clock } from "lucide-react";
import { SessionReview } from "@/components/review/SessionReview";
import { formatClock } from "@/lib/dates";
import type { SessionRecord, TakeRecord } from "@/lib/types";

interface ReviewStageProps {
  session: SessionRecord;
  takes: TakeRecord[];
  remainingMs: number | null;
  reviewOver: boolean;
}

/** The review at the end of a session, with a soft clock so the ten minutes stay ten minutes. */
export function ReviewStage({ session, takes, remainingMs, reviewOver }: ReviewStageProps) {
  return (
    <div className="animate-fade">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-accent-text">Review</p>
          <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{session.scenario.title}</h1>
        </div>
        {remainingMs !== null && (
          <p className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-muted">
            <Clock size={14} aria-hidden />
            {reviewOver ? (
              "Time is up"
            ) : (
              <span role="timer" aria-label="Review time left" className="tnum font-medium text-ink">
                {formatClock(remainingMs / 1000)}
              </span>
            )}
          </p>
        )}
      </div>
      <SessionReview session={session} takes={takes} />
    </div>
  );
}

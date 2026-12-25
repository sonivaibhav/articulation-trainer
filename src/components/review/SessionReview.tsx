"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { StatTile } from "@/components/charts/StatTile";
import { Banner } from "@/components/ui/Banner";
import { Card } from "@/components/ui/Card";
import { summarizeSession } from "@/lib/analysis/score";
import { cn } from "@/lib/cn";
import type { SessionRecord, TakeRecord } from "@/lib/types";
import { ScoreHero } from "./ScoreHero";
import { TakeReview } from "./TakeReview";

interface SessionReviewProps {
  session: SessionRecord;
  takes: TakeRecord[];
}

/** The review of a whole session: the summary, then one tab per take. */
export function SessionReview({ session, takes }: SessionReviewProps) {
  const [selected, setSelected] = useState(0);
  const summary = summarizeSession(takes);
  const active = takes[Math.min(selected, takes.length - 1)];
  const pending = takes.some((t) => t.status !== "done" && t.status !== "error");
  const improved =
    summary.firstScore !== null && summary.bestScore !== null && summary.bestScore > summary.firstScore
      ? summary.bestScore - summary.firstScore
      : null;

  if (takes.length === 0) {
    return <p className="text-sm text-muted">No takes were recorded in this session.</p>;
  }

  return (
    <div className="space-y-4">
      {takes.some((t) => t.transcript?.demo || t.coaching?.demo) && (
        <Banner tone="info" title="Demo mode">
          The transcripts and coaching below are samples. Your recordings are real. Connect a speech-to-text service to
          review your own words.
        </Banner>
      )}

      <Card>
        <ScoreHero
          score={summary.overall}
          label="Session score"
          deliveryOnly={summary.deliveryOnly}
          pending={pending}
        />
        {improved !== null && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted">
            <span className="tnum font-semibold text-ink">{summary.firstScore}</span>
            <ArrowRight size={14} aria-hidden />
            <span className="tnum font-semibold text-ink">{summary.bestScore}</span>
            <span>
              Up {improved} {improved === 1 ? "point" : "points"} from your first take to your best.
            </span>
          </p>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Average pace"
          value={summary.wpm === null ? null : String(summary.wpm)}
          unit="words/min"
        />
        <StatTile
          label="Filler words"
          value={summary.fillersPerMin === null ? null : summary.fillersPerMin.toFixed(1)}
          unit="per min"
        />
      </div>

      <div role="tablist" aria-label="Takes" className="flex gap-2 rounded-2xl border border-line bg-surface-2 p-1">
        {takes.map((take, index) => {
          const isActive = take.id === active.id;
          return (
            <button
              key={take.id}
              type="button"
              role="tab"
              id={`take-tab-${take.id}`}
              aria-selected={isActive}
              aria-controls="take-panel"
              onClick={() => setSelected(index)}
              className={cn(
                "flex min-h-12 flex-1 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-sm transition",
                isActive ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink",
              )}
            >
              <span className="font-medium">{take.title}</span>
              <span className="tnum text-xs text-muted">
                {take.score ? take.score.overall : take.status === "error" ? "Not reviewed" : take.status === "done" ? "–" : "…"}
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="take-panel" aria-labelledby={`take-tab-${active.id}`} key={active.id} className="animate-fade">
        <TakeReview session={session} take={active} />
      </div>
    </div>
  );
}

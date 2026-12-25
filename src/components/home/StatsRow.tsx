import Link from "next/link";
import { StatTile } from "@/components/charts/StatTile";
import { StatusDot } from "@/components/ui/Chip";
import { PACE_LABEL, PACE_TONE, fillerVerdict, paceBand } from "@/lib/analysis/delivery";
import { summarizeMetric, toPoints } from "@/lib/progress";
import type { SessionRecord } from "@/lib/types";

const WINDOW = 7;

/** The headline numbers on the home screen: averages over the latest sessions. */
export function StatsRow({ sessions }: { sessions: SessionRecord[] }) {
  const points = toPoints(sessions);
  if (points.length === 0) return null;

  const score = summarizeMetric(points, "score", WINDOW);
  const pace = summarizeMetric(points, "wpm", WINDOW);
  const fillers = summarizeMetric(points, "fillers", WINDOW);
  const covered = Math.min(points.length, WINDOW);
  // The earlier window can be shorter than the latest one while the history is still young.
  const versus = `the ${score.previousCount} before`;
  const wpm = pace.current === null ? null : Math.round(pace.current);
  const fillerRate = fillers.current === null ? null : Math.round(fillers.current * 10) / 10;
  const band = wpm === null ? null : paceBand(wpm);
  const fillerNote = fillerRate === null ? null : fillerVerdict(fillerRate);

  return (
    <section aria-labelledby="recent-stats">
      <div className="flex items-baseline justify-between">
        <h2 id="recent-stats" className="text-sm font-semibold text-muted">
          {covered === 1 ? "Your first session" : `Your last ${covered} sessions`}
        </h2>
        <Link href="/history" className="text-sm font-medium text-accent-text hover:underline">
          See progress
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <StatTile
          className="col-span-2"
          label="Average score"
          value={score.current === null ? null : String(Math.round(score.current))}
          unit="out of 100"
          trend={score.trend}
          delta={score.change === null ? null : { value: score.change, goodWhenUp: true, versus }}
        />
        <StatTile
          label="Pace"
          value={wpm === null ? null : String(wpm)}
          unit="words/min"
          note={
            band ? (
              <>
                <StatusDot tone={PACE_TONE[band]} />
                {PACE_LABEL[band]}
              </>
            ) : undefined
          }
        />
        <StatTile
          label="Filler words"
          value={fillerRate === null ? null : fillerRate.toFixed(1)}
          unit="per min"
          note={
            fillerNote ? (
              <>
                <StatusDot tone={fillerNote.tone} />
                {fillerNote.label}
              </>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}

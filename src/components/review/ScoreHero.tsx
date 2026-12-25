import { TIER_LABEL, scoreTier } from "@/lib/analysis/score";
import { Meter } from "@/components/ui/Meter";

interface ScoreHeroProps {
  /** 0 to 100, or null when nothing could be scored yet. */
  score: number | null;
  /** What the number covers, for example "Session score". */
  label: string;
  deliveryOnly?: boolean;
  pending?: boolean;
}

/** The one big number of a review. */
export function ScoreHero({ score, label, deliveryOnly, pending }: ScoreHeroProps) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-1 flex items-end gap-3">
        <p className="text-[56px] font-semibold leading-none tracking-tight text-ink">
          {score === null ? <span className="text-faint">–</span> : score}
        </p>
        <p className="pb-1.5 text-sm text-muted">
          {score === null ? (pending ? "Scoring your takes…" : "Not scored") : `out of 100 · ${TIER_LABEL[scoreTier(score)]}`}
        </p>
      </div>
      <Meter
        thick
        className="mt-4"
        value={(score ?? 0) / 100}
        label={label}
        valueText={score === null ? "Not scored yet" : `${score} out of 100`}
      />
      {deliveryOnly && score !== null && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          This score covers delivery only: pace and filler words. Connect an AI coach to score the message as well.
        </p>
      )}
    </div>
  );
}

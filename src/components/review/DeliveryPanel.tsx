import { PACE, PACE_LABEL, PACE_TONE, fillerVerdict } from "@/lib/analysis/delivery";
import { StatTile } from "@/components/charts/StatTile";
import { StatusDot } from "@/components/ui/Chip";
import { formatClock } from "@/lib/dates";
import type { DeliveryMetrics, RoundKind } from "@/lib/types";

function sorted(breakdown: Record<string, number>): [string, number][] {
  return Object.entries(breakdown).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

interface DeliveryPanelProps {
  delivery: DeliveryMetrics;
  kind: RoundKind;
  targetSec: number;
  limitSec: number;
}

/** Measured delivery for one take: pace, fillers, hedges and length. */
export function DeliveryPanel({ delivery, kind, targetSec, limitSec }: DeliveryPanelProps) {
  const fillers = delivery.fillersPerMin === null ? null : fillerVerdict(delivery.fillersPerMin);
  const fillerList = sorted(delivery.fillerBreakdown);
  const hedgeList = sorted(delivery.hedgeBreakdown);
  const hasTarget = kind !== "first" && targetSec < limitSec;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Pace"
          value={delivery.wpm === null ? null : String(delivery.wpm)}
          unit="words/min"
          note={
            delivery.paceBand ? (
              <>
                <StatusDot tone={PACE_TONE[delivery.paceBand]} />
                {PACE_LABEL[delivery.paceBand]}
              </>
            ) : (
              "Too short to measure"
            )
          }
        />
        <StatTile
          label="Filler words"
          value={delivery.fillersPerMin === null ? null : delivery.fillersPerMin.toFixed(1)}
          unit="per min"
          note={
            fillers ? (
              <>
                <StatusDot tone={fillers.tone} />
                {fillers.label}, {delivery.fillerCount} in total
              </>
            ) : (
              `${delivery.fillerCount} in total`
            )
          }
        />
        <StatTile
          label="Hedges"
          value={String(delivery.hedgeCount)}
          note={delivery.hedgeCount === 0 ? "Nothing softened" : delivery.hedgeCount >= 3 ? "They soften your point" : "A few softeners"}
        />
        <StatTile
          label="Length"
          value={formatClock(Math.round(delivery.durationSec))}
          note={hasTarget ? `Aim was about ${formatClock(targetSec)}` : `${delivery.wordCount} words`}
        />
      </div>

      {delivery.wpm !== null && <PaceGauge wpm={delivery.wpm} />}

      {fillerList.length > 0 && (
        <WordList title="Fillers you used" className="hl-crutch" items={fillerList} />
      )}
      {hedgeList.length > 0 && <WordList title="Hedges you used" className="hl-hedge" items={hedgeList} />}

      {delivery.longPauses > 0 && (
        <p className="text-sm text-muted">
          {delivery.longPauses === 1 ? "One pause" : `${delivery.longPauses} pauses`} of two seconds or more. The longest was{" "}
          {delivery.longestPauseSec.toFixed(1)} seconds. A pause before a key point works for you. A pause while you search
          for words does not.
        </p>
      )}
    </div>
  );
}

function WordList({ title, items, className }: { title: string; items: [string, number][]; className: string }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-muted">{title}</p>
      <ul className="flex flex-wrap gap-2">
        {items.slice(0, 8).map(([label, count]) => (
          <li key={label} className="text-sm text-ink">
            <span className={className}>{label.replace(" (opener)", "")}</span>
            <span className="tnum ml-1.5 text-muted">×{count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const GAUGE_MIN = 90;
const GAUGE_MAX = 210;

/** Where the pace sits against the range that is easiest to follow. */
function PaceGauge({ wpm }: { wpm: number }) {
  const at = (value: number) =>
    ((Math.min(GAUGE_MAX, Math.max(GAUGE_MIN, value)) - GAUGE_MIN) / (GAUGE_MAX - GAUGE_MIN)) * 100;
  return (
    <div
      role="img"
      aria-label={`Your pace was ${wpm} words per minute. The range that is easiest to follow is ${PACE.idealMin} to ${PACE.idealMax}.`}
      className="rounded-2xl border border-line bg-surface p-4"
    >
      <div className="relative h-2 rounded-full bg-surface-2">
        <div
          className="absolute inset-y-0 rounded-full bg-good opacity-35"
          style={{ left: `${at(PACE.idealMin)}%`, width: `${at(PACE.idealMax) - at(PACE.idealMin)}%` }}
        />
        <div
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface"
          style={{ left: `${at(wpm)}%` }}
        />
      </div>
      <div className="tnum relative mt-2 h-4 text-[11px] text-faint">
        <span className="absolute left-0">Slower</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${(at(PACE.idealMin) + at(PACE.idealMax)) / 2}%` }}>
          {PACE.idealMin} to {PACE.idealMax}
        </span>
        <span className="absolute right-0">Faster</span>
      </div>
    </div>
  );
}

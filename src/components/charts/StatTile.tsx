import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Sparkline } from "./Sparkline";

export interface Delta {
  /** Signed change. */
  value: number;
  /** Whether a higher number is the better outcome. */
  goodWhenUp: boolean;
  /** What the change is measured against, for example "previous 7 sessions". */
  versus: string;
  /** Decimal places shown. */
  digits?: number;
}

interface StatTileProps {
  label: string;
  /** Already formatted. Null shows a dash. */
  value: string | null;
  unit?: string;
  /** A short line under the value. Pair any status colour with words. */
  note?: ReactNode;
  delta?: Delta | null;
  /** Up to twelve recent values, oldest first, drawn as a sparkline. */
  trend?: number[];
  className?: string;
}

/**
 * One headline number: a label, the value, and optionally a change against a
 * named period and a small trend. The value uses proportional figures.
 */
export function StatTile({ label, value, unit, note, delta, trend, className }: StatTileProps) {
  return (
    <div className={cn("rounded-2xl border border-line bg-surface p-4", className)}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <p className="text-[26px] font-semibold leading-none tracking-tight text-ink">
          {value ?? <span className="text-faint">–</span>}
          {value !== null && unit ? <span className="ml-1 text-sm font-medium text-muted">{unit}</span> : null}
        </p>
        {trend && trend.length >= 2 ? <Sparkline values={trend} className="mb-0.5" /> : null}
      </div>
      {delta ? <DeltaLine delta={delta} /> : null}
      {note ? <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">{note}</div> : null}
    </div>
  );
}

function DeltaLine({ delta }: { delta: Delta }) {
  const digits = delta.digits ?? 0;
  const rounded = Number(delta.value.toFixed(digits));
  const flat = rounded === 0;
  const up = rounded > 0;
  const good = flat ? null : up === delta.goodWhenUp;
  const Icon = flat ? Minus : up ? ArrowUp : ArrowDown;
  const amount = `${up ? "+" : flat ? "" : "−"}${Math.abs(rounded).toFixed(digits)}`;
  return (
    <p className="mt-2 flex items-center gap-1 text-xs text-muted">
      <Icon
        size={13}
        strokeWidth={2.5}
        aria-hidden
        className={good === null ? "text-faint" : good ? "text-good" : "text-bad"}
      />
      <span className="font-medium text-ink">{amount}</span>
      <span>
        vs {delta.versus}
        {good === null ? "" : good ? ", better" : ", worse"}
      </span>
    </p>
  );
}

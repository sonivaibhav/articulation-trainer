import { cn } from "@/lib/cn";

interface SparklineProps {
  /** Oldest first. At most the last twelve are drawn. */
  values: number[];
  width?: number;
  height?: number;
  className?: string;
}

/**
 * A tiny trend line with no axes. The line is drawn in the quiet hue and the
 * latest point in the accent, so the eye lands on "now".
 */
export function Sparkline({ values, width = 72, height = 26, className }: SparklineProps) {
  const recent = values.slice(-12);
  if (recent.length < 2) return null;
  const min = Math.min(...recent);
  const max = Math.max(...recent);
  const span = max - min || 1;
  const pad = 4;
  const x = (i: number) => pad + (i / (recent.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const path = recent.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = recent.length - 1;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={cn("shrink-0 overflow-visible", className)}
    >
      <path d={path} fill="none" stroke="var(--viz-mute)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last)} cy={y(recent[last])} r={4} fill="var(--viz-series)" stroke="var(--surface)" strokeWidth={2} />
    </svg>
  );
}

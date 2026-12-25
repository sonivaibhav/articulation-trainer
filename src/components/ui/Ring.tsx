import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface RingProps {
  /** 0 to 1. */
  progress: number;
  size?: number;
  stroke?: number;
  tone?: "accent" | "warn" | "bad" | "good";
  /** Where to draw a small tick on the track, 0 to 1. Used for the target time. */
  mark?: number;
  children?: ReactNode;
  className?: string;
}

const TONE_VAR = { accent: "var(--accent)", warn: "var(--warn)", bad: "var(--bad)", good: "var(--good)" };

/** A circular progress track for timers. Purely visual: put the readable value in `children`. */
export function Ring({ progress, size = 240, stroke = 10, tone = "accent", mark, children, className }: RingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(1, Math.max(0, progress));
  const center = size / 2;

  let tick: ReactNode = null;
  if (typeof mark === "number" && mark > 0 && mark < 1) {
    const angle = mark * 2 * Math.PI - Math.PI / 2;
    const inner = radius - stroke / 2 - 3;
    const outer = radius + stroke / 2 + 3;
    tick = (
      <line
        x1={center + inner * Math.cos(angle)}
        y1={center + inner * Math.sin(angle)}
        x2={center + outer * Math.cos(angle)}
        y2={center + outer * Math.sin(angle)}
        stroke="var(--text)"
        strokeWidth={2}
        strokeLinecap="round"
      />
    );
  }

  return (
    <div className={cn("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="absolute inset-0">
        <circle cx={center} cy={center} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={TONE_VAR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: "stroke-dashoffset 0.25s linear, stroke 0.3s ease" }}
        />
        {tick}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

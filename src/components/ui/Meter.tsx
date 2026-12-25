import { cn } from "@/lib/cn";

interface MeterProps {
  /** 0 to 1. */
  value: number;
  /** Accessible name, for example "Structure". */
  label: string;
  /** Text read out as the value, for example "4 out of 5". */
  valueText: string;
  className?: string;
  thick?: boolean;
}

/**
 * A single ratio against a limit. The unfilled track is a faint step of the
 * same hue as the fill, so the bar reads as one scale.
 */
export function Meter({ value, label, valueText, className, thick }: MeterProps) {
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={valueText}
      className={cn("w-full overflow-hidden rounded-full bg-accent-soft", thick ? "h-2.5" : "h-1.5", className)}
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  );
}

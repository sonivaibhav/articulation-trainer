import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "accent" | "good" | "warn" | "bad";

const TONES: Record<Tone, string> = {
  neutral: "border-line bg-surface-2 text-muted",
  accent: "border-transparent bg-accent-soft text-accent-text",
  good: "border-transparent bg-good-soft text-ink",
  warn: "border-transparent bg-warn-soft text-ink",
  bad: "border-transparent bg-bad-soft text-ink",
};

interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
}

export function Chip({ tone = "neutral", className, ...rest }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none",
        TONES[tone],
        className,
      )}
      {...rest}
    />
  );
}

/** A small coloured dot that carries a status next to its label. */
export function StatusDot({ tone, className }: { tone: "good" | "warn" | "bad" | "accent" | "mute"; className?: string }) {
  const color = {
    good: "bg-good",
    warn: "bg-warn",
    bad: "bg-bad",
    accent: "bg-accent",
    mute: "bg-faint",
  }[tone];
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", color, className)} />;
}

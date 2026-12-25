import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Less padding, for dense lists. */
  tight?: boolean;
}

export function Card({ className, tight, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-surface shadow-card",
        tight ? "p-4" : "p-5",
        className,
      )}
      {...rest}
    />
  );
}

/** Small uppercase label used above card content. */
export function Eyebrow({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-[11px] font-semibold uppercase tracking-[0.14em] text-faint", className)}
      {...rest}
    />
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "warn" | "bad" | "good";

const TONES: Record<Tone, string> = {
  info: "bg-accent-soft",
  warn: "bg-warn-soft",
  bad: "bg-bad-soft",
  good: "bg-good-soft",
};

interface BannerProps {
  tone?: Tone;
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Banner({ tone = "info", icon, title, children, action, className }: BannerProps) {
  return (
    <div
      role={tone === "bad" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-2xl border border-line p-4 text-sm", TONES[tone], className)}
    >
      {icon ? <span className="mt-0.5 shrink-0 text-ink">{icon}</span> : null}
      <div className="min-w-0 flex-1 leading-relaxed text-ink">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cn("text-muted", title && "mt-0.5")}>{children}</div>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}

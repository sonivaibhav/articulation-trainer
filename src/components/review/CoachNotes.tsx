import { Check, CircleDashed, RefreshCw, Sparkles, Wrench } from "lucide-react";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Meter } from "@/components/ui/Meter";
import type { Coaching, FrameworkPart, TakeError } from "@/lib/types";

interface CoachNotesProps {
  coaching: Coaching;
  /** Set when the AI coach failed and the built-in coach stepped in. */
  error?: TakeError;
  onRetry?: () => void;
}

/** The coach's written feedback: what worked and what to fix. */
export function CoachNotes({ coaching, error, onRetry }: CoachNotesProps) {
  const isAi = coaching.source === "ai";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={isAi ? "accent" : "neutral"}>
          <Sparkles size={12} aria-hidden />
          {coaching.demo ? "Sample coaching" : isAi ? "AI coach" : "Built-in coach"}
        </Chip>
        {!isAi && !error && (
          <span className="text-xs text-muted">Checks delivery and your opening. It cannot judge content.</span>
        )}
      </div>

      {error && (
        <Banner
          tone="warn"
          title="The AI coach was not available"
          action={
            onRetry ? (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                <RefreshCw size={14} aria-hidden /> Try the AI coach again
              </Button>
            ) : undefined
          }
        >
          {error.message} The built-in coach reviewed this take instead.
        </Banner>
      )}

      {coaching.bottomLineFirst !== null && (
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${
              coaching.bottomLineFirst ? "bg-good-soft" : "bg-warn-soft"
            }`}
          >
            {coaching.bottomLineFirst ? (
              <Check size={14} strokeWidth={3} className="text-good" aria-hidden />
            ) : (
              <CircleDashed size={14} strokeWidth={2.5} className="text-warn" aria-hidden />
            )}
          </span>
          <div>
            <p className="text-[15px] font-semibold text-ink">
              {coaching.bottomLineFirst ? "Your main point came first" : "Your main point came late"}
            </p>
            {coaching.coreMessage && (
              <p className="mt-1 text-sm leading-relaxed text-muted">What the coach heard: “{coaching.coreMessage}”</p>
            )}
          </div>
        </div>
      )}

      {coaching.strength && (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">What worked</h4>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{coaching.strength}</p>
        </section>
      )}

      {coaching.fixes.length > 0 && (
        <section>
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
            <Wrench size={12} aria-hidden /> Fix next
          </h4>
          <ol className="mt-2 space-y-3">
            {coaching.fixes.map((fix, index) => (
              <li key={index} className="rounded-2xl border border-line bg-surface-2 p-4">
                <p className="text-[15px] leading-relaxed text-ink">{fix.issue}</p>
                {fix.tryInstead && (
                  <p className="mt-2 border-l-2 border-accent pl-3 text-sm leading-relaxed text-muted">
                    <span className="font-semibold text-ink">Try: </span>
                    {fix.tryInstead}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {coaching.fixes.length === 0 && coaching.strength && (
        <p className="text-sm text-muted">Nothing stood out to fix in this take.</p>
      )}
    </div>
  );
}

const SCORE_LABELS: [key: "structure" | "clarity" | "concision" | "presence", label: string, hint: string][] = [
  ["structure", "Structure", "Point first, then the parts in order"],
  ["clarity", "Clarity", "Concrete and specific"],
  ["concision", "Concision", "No wind-up or repetition"],
  ["presence", "Presence", "Decisive, few hedges"],
];

interface StructurePanelProps {
  coaching: Coaching;
  parts: FrameworkPart[];
}

/** How the take covered the requested structure, and the coach's four scores. */
export function StructurePanel({ coaching, parts }: StructurePanelProps) {
  const labelOf = new Map(parts.map((p) => [p.key, p.label]));
  return (
    <div className="space-y-5">
      {coaching.frameworkParts.length > 0 && (
        <ul className="space-y-3">
          {coaching.frameworkParts.map((part) => (
            <li key={part.key} className="flex items-start gap-3">
              <span
                className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${
                  part.covered ? "bg-good-soft" : "bg-surface-2"
                }`}
              >
                {part.covered ? (
                  <Check size={12} strokeWidth={3} className="text-good" aria-hidden />
                ) : (
                  <CircleDashed size={12} className="text-faint" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {labelOf.get(part.key) ?? part.key}
                  <span className="sr-only">{part.covered ? ": covered" : ": missing"}</span>
                </p>
                {part.note && <p className="text-sm text-muted">{part.note}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {coaching.scores && (
        <dl className="space-y-3">
          {SCORE_LABELS.map(([key, label, hint]) => {
            const value = coaching.scores![key];
            return (
              <div key={key}>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-sm font-medium text-ink">
                    {label} <span className="font-normal text-muted">· {hint}</span>
                  </dt>
                  <dd className="tnum text-sm text-ink">
                    {value}
                    <span className="text-muted">/5</span>
                  </dd>
                </div>
                <Meter className="mt-1.5" value={value / 5} label={label} valueText={`${value} out of 5`} />
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

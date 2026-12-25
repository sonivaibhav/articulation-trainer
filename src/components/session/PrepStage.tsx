"use client";

import { useId } from "react";
import { Card, Eyebrow } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { formatClock } from "@/lib/dates";
import { getFramework } from "@/lib/frameworks";
import { CATEGORY_LABELS } from "@/lib/scenarios";
import type { SessionRecord } from "@/lib/types";

interface PrepStageProps {
  session: SessionRecord;
  remainingMs: number;
  totalMs: number;
  /** Called on every change of the one-sentence point. */
  onIntent: (text: string) => void;
}

/** The preparation minute: the brief, the structure to use, and room to jot down the point. */
export function PrepStage({ session, remainingMs, totalMs, onIntent }: PrepStageProps) {
  const { scenario } = session;
  const framework = getFramework(scenario.framework);
  const inputId = useId();
  const left = Math.max(0, remainingMs);

  return (
    <div className="animate-fade">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-accent-text">Prepare</p>
          <p className="mt-0.5 text-sm text-muted">Think it through. No recording yet.</p>
        </div>
        <p
          role="timer"
          aria-label="Preparation time left"
          className="tnum text-[40px] font-semibold leading-none tracking-tight"
        >
          {formatClock(left / 1000)}
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-accent-soft" aria-hidden>
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200 ease-linear"
          style={{ width: `${totalMs > 0 ? (left / totalMs) * 100 : 0}%` }}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Chip tone="accent">{scenario.custom ? "Your topic" : CATEGORY_LABELS[scenario.category]}</Chip>
      </div>
      <h1 className="mt-3 text-2xl font-semibold leading-tight tracking-tight">{scenario.title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{scenario.situation}</p>

      <Card className="mt-4" tight>
        <Eyebrow>Your task</Eyebrow>
        <p className="mt-1.5 text-[17px] font-medium leading-snug">{scenario.task}</p>
      </Card>

      <Card className="mt-3" tight>
        <div className="flex items-baseline justify-between gap-3">
          <Eyebrow>Structure</Eyebrow>
          <p className="text-sm font-semibold">
            {framework.name}
            {framework.longName !== framework.name ? (
              <span className="font-normal text-muted"> · {framework.longName}</span>
            ) : null}
          </p>
        </div>
        <ol className="mt-3 space-y-2.5">
          {framework.parts.map((part, index) => (
            <li key={part.key} className="flex gap-3">
              <span className="tnum mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-text">
                {index + 1}
              </span>
              <p className="text-[15px] leading-snug">
                <span className="font-semibold">{part.label}.</span> <span className="text-muted">{part.cue}</span>
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
          Start with: <span className="text-ink">“{framework.opener}”</span>
        </p>
      </Card>

      <div className="mt-4">
        <label htmlFor={inputId} className="text-sm font-medium">
          Your point in one sentence <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={inputId}
          type="text"
          maxLength={300}
          defaultValue={session.intent ?? ""}
          onChange={(event) => onIntent(event.target.value)}
          placeholder="If they remember one thing, it is…"
          autoComplete="off"
          enterKeyHint="done"
          className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none"
        />
        <p className="mt-1.5 text-xs text-faint">The coach checks whether this is what came across.</p>
      </div>
    </div>
  );
}

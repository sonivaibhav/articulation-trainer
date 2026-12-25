"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

interface Option<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string | number> {
  label: string;
  /** Hide the label visually when the surrounding text already names the control. */
  hideLabel?: boolean;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** A row of mutually exclusive choices, built on native radio buttons. */
export function Segmented<T extends string | number>({
  label,
  hideLabel,
  options,
  value,
  onChange,
  className,
}: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className={cn("mb-2 text-sm font-medium text-ink", hideLabel && "sr-only")}>{label}</legend>
      <div className="flex rounded-2xl border border-line bg-surface-2 p-1">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={String(option.value)}
              className={cn(
                "relative flex h-9 flex-1 cursor-pointer items-center justify-center rounded-xl px-2 text-sm font-medium transition",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                selected ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink",
              )}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={selected}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

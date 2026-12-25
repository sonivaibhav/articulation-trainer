"use client";

import { useEffect, useRef } from "react";

const WEIGHTS = [0.5, 0.78, 1, 0.78, 0.5];

interface LevelMeterProps {
  /** Returns the current input level from 0 to 1. Must be a stable function. */
  getLevel: () => number;
  active: boolean;
}

/**
 * Five bars that move with the speaker's voice, so it is obvious that the
 * microphone is hearing them. The bars are driven directly, outside React,
 * because they change on every frame.
 */
export function LevelMeter({ getLevel, active }: LevelMeterProps) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let smooth = 0;
    const loop = () => {
      const level = getLevel();
      // Rise at once, fall gently.
      smooth = level > smooth ? level : smooth * 0.88 + level * 0.12;
      bars.current.forEach((bar, index) => {
        if (bar) bar.style.transform = `scaleY(${0.16 + Math.min(1, smooth * WEIGHTS[index] * 1.5) * 0.84})`;
      });
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [active, getLevel]);

  return (
    <div aria-hidden className="flex h-7 items-center justify-center gap-1.5">
      {WEIGHTS.map((_, index) => (
        <span
          key={index}
          ref={(element) => {
            bars.current[index] = element;
          }}
          className="h-full w-1.5 origin-center rounded-full bg-accent"
          style={{ transform: "scaleY(0.16)" }}
        />
      ))}
    </div>
  );
}

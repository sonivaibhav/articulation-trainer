"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FILLERS, PACE } from "@/lib/analysis/delivery";
import { parseDateKey } from "@/lib/dates";
import { METRIC_INFO, formatMetric, type Metric, type ProgressPoint } from "@/lib/progress";

/**
 * One metric across sessions, oldest to newest: a single line, one axis, the
 * latest value labelled at the end of the line, and target lines where the
 * metric has a target.
 *
 * Pointing at, touching or arrowing through the chart reads out one session in
 * the strip above the plot. The strip sits above the plot instead of floating
 * over it, because on a phone a floating box hides the very line being read.
 * The table next to the chart holds the same numbers.
 */

interface TrendChartProps {
  /** Oldest first. Sessions without a value for the metric are skipped. */
  points: ProgressPoint[];
  metric: Metric;
  /** Shown above the plot while no session is being read, for example a one-line summary. */
  note?: string;
}

interface Axis {
  min: number;
  max: number;
  ticks: number[];
}

/** Picks the smallest step that keeps the axis to five intervals or fewer. */
function buildAxis(low: number, high: number, steps: number[]): Axis {
  for (const step of steps) {
    const min = Math.floor(low / step) * step;
    const max = Math.max(min + step, Math.ceil(high / step) * step);
    const count = Math.round((max - min) / step);
    if (count <= 5 || step === steps[steps.length - 1]) {
      return { min, max, ticks: Array.from({ length: count + 1 }, (_, i) => min + i * step) };
    }
  }
  return { min: low, max: high, ticks: [low, high] };
}

export interface ReferenceLine {
  value: number;
  /** The name and the number, as shown at the end of the line. */
  label: string;
}

/** Target lines for a metric. The score has no fixed target. */
export function referenceLines(metric: Metric): ReferenceLine[] {
  if (metric === "wpm") {
    return [
      { value: PACE.idealMax, label: `Target max ${PACE.idealMax}` },
      { value: PACE.idealMin, label: `Target min ${PACE.idealMin}` },
    ];
  }
  if (metric === "fillers") return [{ value: FILLERS.clean, label: `Clean limit ${FILLERS.clean}` }];
  return [];
}

function axisFor(metric: Metric, values: number[]): Axis {
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (metric === "score") {
    // Room above and below the line, a span of at least 20 points, never outside 0 to 100.
    let min = Math.max(0, low - 5);
    let max = Math.min(100, high + 5);
    if (max - min < 20) {
      min = Math.max(0, max - 20);
      max = Math.min(100, min + 20);
    }
    return buildAxis(min, max, [10, 20, 25, 50]);
  }
  if (metric === "wpm") {
    // Always show the target range, so the line can be read against it.
    return buildAxis(Math.min(low, PACE.okMin), Math.max(high, PACE.okMax), [10, 20, 50, 100]);
  }
  return buildAxis(0, Math.max(high, FILLERS.clean + 1), [1, 2, 5, 10, 20]);
}

function shortDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function longDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

const HEIGHT = 232;
const MARGIN = { top: 14, right: 46, bottom: 28, left: 34 };

export function TrendChart({ points, metric, note }: TrendChartProps) {
  const info = METRIC_INFO[metric];
  const data = useMemo(
    () =>
      points.flatMap((point) => {
        const value = point[metric];
        return typeof value === "number" ? [{ ...point, value }] : [];
      }),
    [points, metric],
  );
  const frameRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const readoutId = useId();

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  // A finger leaves the screen after every touch, so a touched session stays
  // selected until the next touch lands somewhere else.
  useEffect(() => {
    if (picked === null) return;
    const release = (event: PointerEvent) => {
      if (event.target instanceof Node && frameRef.current?.contains(event.target)) return;
      setPicked(null);
    };
    document.addEventListener("pointerdown", release);
    return () => document.removeEventListener("pointerdown", release);
  }, [picked]);

  if (data.length < 2) {
    return (
      <div>
        {note ? <p className="text-sm text-ink">{note}</p> : null}
        <p className="py-10 text-center text-sm text-muted">
          {data.length === 0
            ? `No session has a ${info.label.toLowerCase()} yet.`
            : "The trend line appears after your second session."}
        </p>
      </div>
    );
  }

  const active = picked !== null && picked < data.length ? picked : null;
  const axis = axisFor(metric, data.map((d) => d.value));
  const refs = referenceLines(metric).filter((r) => r.value >= axis.min && r.value <= axis.max);
  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const last = data.length - 1;
  const x = (index: number) => MARGIN.left + (index / last) * plotW;
  const y = (value: number) => MARGIN.top + (1 - (value - axis.min) / (axis.max - axis.min)) * plotH;
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const bottom = MARGIN.top + plotH;
  const area = `${line} L${x(last).toFixed(1)},${bottom} L${x(0).toFixed(1)},${bottom} Z`;
  const middle = Math.round(last / 2);
  const showMiddle = data.length >= 7 && plotW >= 220;

  const nearest = (clientX: number): number => {
    const plot = plotRef.current;
    if (!plot || plotW <= 0) return last;
    const offset = clientX - plot.getBoundingClientRect().left - MARGIN.left;
    return Math.min(last, Math.max(0, Math.round((offset / plotW) * last)));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const from = active ?? last;
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = Math.max(0, from - 1);
    else if (event.key === "ArrowRight") next = Math.min(last, from + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape") {
      setPicked(null);
      return;
    }
    if (next !== null) {
      event.preventDefault();
      setPicked(next);
    }
  };

  const shown = active === null ? null : data[active];

  return (
    <div
      ref={frameRef}
      role="group"
      tabIndex={0}
      aria-label={`${info.label} for your last ${data.length} sessions. Use the left and right arrow keys to read each session.`}
      aria-describedby={readoutId}
      className="-m-2 rounded-xl p-2"
      onFocus={() => setPicked((current) => current ?? last)}
      onBlur={() => setPicked(null)}
      onKeyDown={onKeyDown}
    >
      {/* The readout: the value leads, then a line key, the day and the session. */}
      <div className="min-h-11">
        {shown ? (
          <div aria-hidden>
            <p className="text-lg font-semibold leading-none text-ink">
              {formatMetric(metric, shown.value)}
              <span className="ml-1 text-xs font-medium text-muted">{info.unit}</span>
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <span
                className="inline-block h-0.5 w-3 shrink-0 rounded-full"
                style={{ background: "var(--viz-series)" }}
              />
              <span className="truncate">
                {longDate(shown.dateKey)} · <span className="text-ink">{shown.title}</span>
              </span>
            </p>
          </div>
        ) : note ? (
          <p className="text-sm text-ink">{note}</p>
        ) : null}
      </div>

      <div
        ref={plotRef}
        className="relative mt-2 touch-pan-y select-none"
        style={{ height: HEIGHT }}
        onPointerMove={(event) => setPicked(nearest(event.clientX))}
        onPointerDown={(event) => setPicked(nearest(event.clientX))}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setPicked(null);
        }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden className="block overflow-visible">
            {/* Grid and axis: solid hairlines, one step off the surface. */}
            {axis.ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotW}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke={tick === axis.min ? "var(--viz-axis)" : "var(--viz-grid)"}
                  strokeWidth={1}
                />
                <text
                  x={MARGIN.left - 8}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  fontSize={11}
                  fill="var(--muted)"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {tick}
                </text>
              </g>
            ))}

            {/* Pace is read against its target range, so a fill under the line would only get in the way. */}
            {metric !== "wpm" && <path d={area} fill="var(--viz-wash)" />}

            {/* Targets: dashed, in the secondary text colour, under the data line. */}
            {refs.map((reference) => (
              <g key={reference.label}>
                <line
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotW}
                  y1={y(reference.value)}
                  y2={y(reference.value)}
                  stroke="var(--muted)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <text
                  x={MARGIN.left + 4}
                  y={y(reference.value) - 5}
                  fontSize={11}
                  fill="var(--muted)"
                  stroke="var(--surface)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  style={{ paintOrder: "stroke" }}
                >
                  {reference.label}
                </text>
              </g>
            ))}

            <path
              d={line}
              fill="none"
              stroke="var(--viz-series)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1={MARGIN.top}
                y2={bottom}
                stroke="var(--viz-axis)"
                strokeWidth={1}
              />
            )}

            {/* The latest session: a dot with a surface ring, and its value as the one direct label. */}
            <circle
              cx={x(last)}
              cy={y(data[last].value)}
              r={4}
              fill="var(--viz-series)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            <text
              x={x(last) + 10}
              y={y(data[last].value)}
              dy="0.34em"
              fontSize={13}
              fontWeight={600}
              fill="var(--text)"
            >
              {formatMetric(metric, data[last].value)}
            </text>

            {active !== null && active !== last && (
              <circle
                cx={x(active)}
                cy={y(data[active].value)}
                r={4}
                fill="var(--viz-series)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
            )}

            <text x={x(0)} y={HEIGHT - 8} fontSize={11} fill="var(--muted)" textAnchor="start">
              {shortDate(data[0].dateKey)}
            </text>
            {showMiddle && (
              <text x={x(middle)} y={HEIGHT - 8} fontSize={11} fill="var(--muted)" textAnchor="middle">
                {shortDate(data[middle].dateKey)}
              </text>
            )}
            <text x={x(last)} y={HEIGHT - 8} fontSize={11} fill="var(--muted)" textAnchor="end">
              {shortDate(data[last].dateKey)}
            </text>
          </svg>
        )}
      </div>

      <p id={readoutId} className="sr-only" aria-live="polite">
        {shown
          ? `${longDate(shown.dateKey)}, ${shown.title}: ${formatMetric(metric, shown.value)} ${info.unit}.`
          : `Latest session: ${formatMetric(metric, data[last].value)} ${info.unit}.`}
      </p>
    </div>
  );
}

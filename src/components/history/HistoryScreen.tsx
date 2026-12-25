"use client";

import { ChartLine, ChevronRight, Table2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { TrendChart, referenceLines } from "@/components/charts/TrendChart";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Segmented } from "@/components/ui/Segmented";
import { useSessionIdsWithTakes, useSessions, useTodayKey } from "@/lib/client/hooks";
import { friendlyDate } from "@/lib/dates";
import { getFramework } from "@/lib/frameworks";
import {
  METRIC_INFO,
  formatMetric,
  summarizeMetric,
  toPoints,
  type Metric,
  type MetricSummary,
  type ProgressPoint,
} from "@/lib/progress";
import type { SessionRecord } from "@/lib/types";
import { SessionDetail } from "./SessionDetail";

const RANGE = 30;

const METRIC_OPTIONS: { value: Metric; label: string }[] = [
  { value: "score", label: "Score" },
  { value: "wpm", label: "Pace" },
  { value: "fillers", label: "Fillers" },
];

/** Progress over time and the list of past sessions, or one session when the address names it. */
export function HistoryScreen() {
  const id = useSearchParams().get("s");
  return id ? <SessionDetail key={id} sessionId={id} /> : <HistoryOverview />;
}

function trendSentence(metric: Metric, summary: MetricSummary): string {
  if (summary.current === null) return "";
  const { digits } = METRIC_INFO[metric];
  const value = formatMetric(metric, summary.current);
  const base = summary.count === 1 ? `Latest session: ${value}.` : `Average of your latest ${summary.count}: ${value}.`;
  if (summary.change === null) return base;
  const rounded = Number(summary.change.toFixed(digits));
  const before = `the ${summary.previousCount} before`;
  if (rounded === 0) return `${base} Level with ${before}.`;
  const amount = Math.abs(rounded).toFixed(digits);
  if (metric === "wpm") return `${base} ${amount} ${rounded > 0 ? "faster" : "slower"} than ${before}.`;
  return `${base} ${rounded > 0 ? "Up" : "Down"} ${amount} on ${before}.`;
}

function HistoryOverview() {
  const sessions = useSessions();
  const withTakes = useSessionIdsWithTakes();
  const todayKey = useTodayKey();
  const [metric, setMetric] = useState<Metric>("score");
  const [asTable, setAsTable] = useState(false);

  if (sessions === undefined || withTakes === undefined || !todayKey) {
    return (
      <div className="space-y-4 pt-1" aria-busy="true" aria-label="Loading">
        <div className="h-8 w-32 rounded bg-surface-2" />
        <div className="h-72 rounded-card border border-line bg-surface" />
      </div>
    );
  }

  // Sessions that were opened but never recorded are noise.
  const listed = sessions.filter((s) => s.completedAt !== null || withTakes.has(s.id));
  const allPoints = toPoints(sessions);
  const points = allPoints.slice(-RANGE);
  const info = METRIC_INFO[metric];
  const sentence = trendSentence(metric, summarizeMetric(allPoints, metric));

  if (listed.length === 0) {
    return (
      <div className="pt-1">
        <h1 className="text-[28px] font-semibold tracking-tight">Progress</h1>
        <Card className="mt-6 text-center">
          <p className="text-lg font-semibold">Nothing here yet</p>
          <p className="mx-auto mt-1.5 max-w-xs text-[15px] leading-relaxed text-muted">
            Your sessions, scores and trends show up here after your first session.
          </p>
          <Link href="/" className={buttonClass("primary", "md", "mt-5")}>
            Go to today&apos;s session
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-4 pt-1">
      <h1 className="text-[28px] font-semibold tracking-tight">Progress</h1>

      {points.length === 0 ? (
        <Card>
          <p className="font-semibold">Trends start with your first reviewed session</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Sessions in demo mode use sample transcripts, so they are not counted here.
          </p>
        </Card>
      ) : (
        <section aria-label="Trend" className="space-y-3">
          <Segmented label="Measure" hideLabel options={METRIC_OPTIONS} value={metric} onChange={setMetric} />
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{info.label} by session</h2>
                <p className="mt-0.5 text-sm leading-snug text-muted">
                  {info.scale}
                  {allPoints.length > RANGE ? `, last ${RANGE} sessions` : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={asTable}
                onClick={() => setAsTable((on) => !on)}
              >
                {asTable ? <ChartLine size={15} aria-hidden /> : <Table2 size={15} aria-hidden />}
                {asTable ? "Chart" : "Table"}
              </Button>
            </div>
            <div className="mt-3">
              {asTable ? (
                <>
                  <p className="mb-3 text-sm text-ink">{sentence}</p>
                  <TrendTable points={points} metric={metric} todayKey={todayKey} />
                </>
              ) : (
                // The chart shows the sentence itself, and swaps it for a session's numbers while one is being read.
                <TrendChart key={metric} points={points} metric={metric} note={sentence} />
              )}
            </div>
          </Card>
        </section>
      )}

      <section aria-labelledby="session-list">
        <h2 id="session-list" className="text-sm font-semibold text-muted">
          Sessions
        </h2>
        <ul className="mt-3 space-y-2.5">
          {listed.map((session) => (
            <SessionRow key={session.id} session={session} todayKey={todayKey} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function SessionRow({ session, todayKey }: { session: SessionRecord; todayKey: string }) {
  const framework = getFramework(session.scenario.framework);
  const score = session.summary?.overall ?? null;
  const unfinished = session.completedAt === null;
  return (
    <li>
      <Link
        href={`/history?s=${session.id}`}
        className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">
            {friendlyDate(session.dateKey, todayKey)} · {framework.name}
          </p>
          <p className="mt-0.5 truncate font-medium">{session.scenario.title}</p>
          {(unfinished || session.demo) && (
            <div className="mt-2 flex gap-1.5">
              {unfinished && <Chip tone="warn">Unfinished</Chip>}
              {session.demo && <Chip>Demo</Chip>}
            </div>
          )}
        </div>
        <p className="text-right">
          <span className="tnum block text-lg font-semibold leading-none">{score ?? "–"}</span>
          <span className="mt-1 block text-[11px] text-faint">{score === null ? "no score" : "score"}</span>
        </p>
        <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
      </Link>
    </li>
  );
}

/** The same numbers as the chart, as a table. */
function TrendTable({ points, metric, todayKey }: { points: ProgressPoint[]; metric: Metric; todayKey: string }) {
  const refs = referenceLines(metric);
  const cell = (value: number | null, m: Metric) => (value === null ? "–" : formatMetric(m, value));
  return (
    <div>
      <div className="max-h-80 overflow-auto rounded-xl border border-line">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">Score, pace and filler words for each session, newest first</caption>
          <colgroup>
            <col />
            {METRIC_OPTIONS.map((option) => (
              <col key={option.value} className="w-[3.25rem]" />
            ))}
          </colgroup>
          <thead className="sticky top-0 bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Session
              </th>
              {METRIC_OPTIONS.map((option) => (
                <th
                  key={option.value}
                  scope="col"
                  className={`py-2 pr-3 text-right font-medium ${option.value === metric ? "text-ink" : ""}`}
                >
                  {option.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((point) => (
              <tr key={point.sessionId} className="border-t border-line">
                <th scope="row" className="px-3 py-2.5 font-normal">
                  <span className="block whitespace-nowrap text-xs text-muted">
                    {friendlyDate(point.dateKey, todayKey)}
                  </span>
                  <span className="line-clamp-2 leading-snug">{point.title}</span>
                </th>
                <td className="tnum py-2.5 pr-3 text-right">{cell(point.score, "score")}</td>
                <td className="tnum py-2.5 pr-3 text-right">{cell(point.wpm, "wpm")}</td>
                <td className="tnum py-2.5 pr-3 text-right">{cell(point.fillers, "fillers")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Score is out of 100. Pace is in words a minute. Fillers are filler words a minute.
        {refs.length > 0 ? ` ${refs.map((r) => r.label).join(", ")}.` : ""}
      </p>
    </div>
  );
}

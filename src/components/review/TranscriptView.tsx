"use client";

import { useMemo } from "react";
import { toSegments } from "@/lib/analysis/markers";
import { splitSentences } from "@/lib/analysis/text";
import { cn } from "@/lib/cn";
import type { Marker, MarkerType, Transcript } from "@/lib/types";

interface TranscriptViewProps {
  transcript: Transcript;
  markers: Marker[];
  /** Index of the sentence where the main point lands, if the coach found one. */
  bottomLineSentence: number | null;
  /** Called with a time in seconds when a sentence is tapped. */
  onSeek?: (sec: number) => void;
}

const CLASS: Record<MarkerType, string> = {
  hesitation: "hl-hesitation",
  crutch: "hl-crutch",
  hedge: "hl-hedge",
};

const KIND_LABEL: Record<MarkerType, string> = {
  hesitation: "Hesitation",
  crutch: "Crutch word",
  hedge: "Hedge",
};

/**
 * The transcript with filler words and hedges highlighted and the sentence
 * that carries the main point marked. Tapping a sentence plays it back.
 */
export function TranscriptView({ transcript, markers, bottomLineSentence, onSeek }: TranscriptViewProps) {
  const sentences = useMemo(() => {
    return splitSentences(transcript.words).map((sentence) => {
      const words = transcript.words.slice(sentence.startWord, sentence.endWord + 1);
      const inside = markers
        .filter((m) => m.start >= sentence.startWord && m.end <= sentence.endWord)
        .map((m) => ({ ...m, start: m.start - sentence.startWord, end: m.end - sentence.startWord }));
      return { sentence, segments: toSegments(words, inside) };
    });
  }, [transcript.words, markers]);

  const present = useMemo(() => new Set(markers.map((m) => m.type)), [markers]);
  const canSeek = Boolean(onSeek) && transcript.hasTimings;

  if (transcript.words.length === 0) {
    return <p className="text-sm text-muted">No speech was detected in this take.</p>;
  }

  return (
    <div>
      <p className="text-[15px] leading-8 text-ink">
        {sentences.map(({ sentence, segments }) => {
          const isPoint = sentence.index === bottomLineSentence;
          const content = segments.map((segment, i) => (
            <span key={i}>
              {i > 0 ? " " : null}
              {segment.type ? (
                <mark className={cn(CLASS[segment.type], "text-ink")} title={KIND_LABEL[segment.type]}>
                  {segment.text}
                </mark>
              ) : (
                segment.text
              )}
            </span>
          ));
          return (
            <span key={sentence.index}>
              <span
                className={cn(
                  isPoint && "hl-point",
                  canSeek && "cursor-pointer rounded-md transition-colors hover:bg-surface-2",
                )}
                {...(canSeek
                  ? {
                      role: "button" as const,
                      tabIndex: 0,
                      "aria-label": `Play from: ${sentence.text}`,
                      onClick: () => onSeek?.(sentence.startSec),
                      onKeyDown: (event: React.KeyboardEvent) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSeek?.(sentence.startSec);
                        }
                      },
                    }
                  : {})}
              >
                {content}
              </span>{" "}
            </span>
          );
        })}
      </p>

      {(present.size > 0 || bottomLineSentence !== null) && (
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Legend">
          {bottomLineSentence !== null && (
            <li className="flex items-center gap-1.5">
              <span className="hl-point text-ink">Aa</span> Main point
            </li>
          )}
          {(["hesitation", "crutch", "hedge"] as const)
            .filter((type) => present.has(type))
            .map((type) => (
              <li key={type} className="flex items-center gap-1.5">
                <span className={cn(CLASS[type], "text-ink")}>Aa</span> {KIND_LABEL[type]}
              </li>
            ))}
        </ul>
      )}
      {canSeek && <p className="mt-3 text-xs text-faint">Tap a sentence to hear it.</p>}
    </div>
  );
}

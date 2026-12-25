"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAudioUrl } from "@/lib/client/hooks";
import { formatClock } from "@/lib/dates";

export interface SeekRequest {
  /** Seconds from the start of the recording. */
  sec: number;
  /** Changes with every request, so the same position can be requested twice. */
  nonce: number;
}

interface AudioPlayerProps {
  takeId: string;
  /** Length measured while recording. Browser recordings often carry no duration of their own. */
  durationMs: number;
  hasAudio: boolean;
  seek?: SeekRequest | null;
  label: string;
}

/** Plays back a stored take, with a scrubber that works for recordings that report no duration. */
export function AudioPlayer({ takeId, durationMs, hasAudio, seek, label }: AudioPlayerProps) {
  const { url, missing } = useAudioUrl(hasAudio ? takeId : null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [measured, setMeasured] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const duration = measured ?? Math.max(0.1, durationMs / 1000);

  // While playing, follow the playhead every frame so the scrubber moves smoothly.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) setPosition(audio.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // A tap on the transcript asks the player to jump there and play.
  useEffect(() => {
    const audio = audioRef.current;
    if (!seek || !audio || !url) return;
    audio.currentTime = Math.max(0, Math.min(seek.sec, duration - 0.05));
    void audio.play().catch(() => {});
  }, [seek, url, duration]);

  const onLoadedMetadata = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setMeasured(audio.duration);
      return;
    }
    // Recordings made in the browser often report an infinite duration.
    // Jumping far past the end makes the browser work out the real length.
    const restore = () => {
      audio.removeEventListener("timeupdate", restore);
      if (Number.isFinite(audio.duration) && audio.duration > 0) setMeasured(audio.duration);
      audio.currentTime = 0;
      setPosition(0);
    };
    audio.addEventListener("timeupdate", restore);
    try {
      audio.currentTime = 1e101;
    } catch {
      audio.removeEventListener("timeupdate", restore);
    }
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (audio.ended || audio.currentTime >= duration - 0.05) audio.currentTime = 0;
      void audio.play().catch(() => setFailed(true));
    } else {
      audio.pause();
    }
  }, [duration]);

  if (!hasAudio || missing) {
    return (
      <p className="rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-muted">
        The recording of this take is no longer on this device. The transcript and coaching are kept.
      </p>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-2.5 pr-4">
      <audio
        ref={audioRef}
        src={url ?? undefined}
        preload="metadata"
        onLoadedMetadata={onLoadedMetadata}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setPosition(duration);
        }}
        onTimeUpdate={(event) => {
          if (!playing) setPosition(event.currentTarget.currentTime);
        }}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        onClick={toggle}
        disabled={!url || failed}
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-solid text-white transition hover:bg-accent-solid-hover active:scale-95 disabled:opacity-40"
      >
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <input
          type="range"
          min={0}
          max={duration}
          step={0.05}
          value={Math.min(position, duration)}
          disabled={!url || failed}
          aria-label={`Position in ${label}`}
          aria-valuetext={`${formatClock(Math.floor(position))} of ${formatClock(Math.floor(duration))}`}
          onChange={(event) => {
            const next = Number(event.target.value);
            setPosition(next);
            if (audioRef.current) audioRef.current.currentTime = next;
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-accent-soft accent-[var(--accent)]"
        />
        <div className="tnum mt-1.5 flex justify-between text-xs text-muted">
          <span>{failed ? "This recording cannot be played here" : formatClock(Math.floor(position))}</span>
          <span>{formatClock(Math.floor(duration))}</span>
        </div>
      </div>
    </div>
  );
}

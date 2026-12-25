/**
 * Short audio cues made with the Web Audio API, so there are no sound files to
 * load. They use the session's audio context, which was unlocked by the tap
 * that started the session.
 */
export type Cue = "start" | "end" | "warn" | "done";

const NOTES: Record<Cue, { freq: number; at: number; length: number }[]> = {
  // Two rising notes: go.
  start: [
    { freq: 587.33, at: 0, length: 0.11 },
    { freq: 880, at: 0.12, length: 0.16 },
  ],
  // Two falling notes: stop.
  end: [
    { freq: 880, at: 0, length: 0.11 },
    { freq: 587.33, at: 0.12, length: 0.2 },
  ],
  warn: [{ freq: 740, at: 0, length: 0.08 }],
  // A small arpeggio for the end of the session.
  done: [
    { freq: 523.25, at: 0, length: 0.12 },
    { freq: 659.25, at: 0.12, length: 0.12 },
    { freq: 783.99, at: 0.24, length: 0.12 },
    { freq: 1046.5, at: 0.36, length: 0.3 },
  ],
};

/** How long each cue lasts in milliseconds, for callers that wait for it to finish. */
export const CUE_MS: Record<Cue, number> = { start: 300, end: 340, warn: 100, done: 700 };

export function playCue(context: AudioContext | null, cue: Cue, volume = 0.12): void {
  if (!context || context.state === "closed") return;
  try {
    if (context.state === "suspended") void context.resume().catch(() => {});
    const now = context.currentTime + 0.01;
    for (const note of NOTES[cue]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note.freq;
      const start = now + note.at;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.length + 0.03);
    }
  } catch {
    // Sound is a nicety. Never let it break a session.
  }
}

/** A short vibration on devices that support it. */
export function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  } catch {
    // Not supported or not allowed.
  }
}

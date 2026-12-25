import { BREATHER_SEC, REVIEW_SEC } from "../scenarios";
import type { SessionRecord, TakeRecord } from "../types";
import { CUE_MS, buzz, playCue } from "./chime";
import { getDb } from "./db";
import { enqueueTake } from "./pipeline";
import { MIC_HELP, MicError, MicSession } from "./recorder";
import { completeSession, newId, requestPersistentStorage, saveTake, updateSession } from "./repo";
import { createScreenLock, type ScreenLock } from "./wakeLock";

/**
 * Runs one practice session: the clock, the microphone and the hand-over of
 * each take to storage. It is a plain class rather than a set of React hooks
 * because it owns timers and a device, and those must keep exact time and be
 * released reliably no matter how the screen re-renders.
 *
 *   preflight -> prep -> [ starting -> round -> saving -> breather ] x rounds -> review -> done
 *
 * The screen subscribes to snapshots of `RunnerState` and calls the public
 * methods from button taps. `start` and `startNow` must be called directly
 * from a tap, because they may ask for the microphone.
 */

export type Stage = "preflight" | "prep" | "starting" | "round" | "saving" | "breather" | "review" | "done";

export interface RunnerState {
  stage: Stage;
  /** The round being recorded, or the one coming up. */
  roundIndex: number;
  /** Milliseconds left in the current timed stage. Null when the stage has no clock. */
  remainingMs: number | null;
  /** Full length of the current timed stage. */
  totalMs: number | null;
  /** True while the microphone permission request is open. */
  opening: boolean;
  micError: string | null;
  /** The microphone was taken away and a tap is needed to go on. */
  needsTap: boolean;
  /** Id of the take that was saved last, for the feedback shown between rounds. */
  lastTakeId: string | null;
  /** The review clock has run out. The review stays open. */
  reviewOver: boolean;
}

export interface ControllerOptions {
  soundCues: boolean;
  prepSec: number;
  /** Index of the first round that still has to be recorded. */
  nextRound: number;
}

const TICK_MS = 200;
const MIN_RECORDING_BYTES = 200;

export class SessionController {
  private state: RunnerState;
  private readonly listeners = new Set<() => void>();
  private mic: MicSession | null = null;
  private lock: ScreenLock | null = null;
  private timer: number | null = null;
  private deadline: number | null = null;
  private busy = false;
  private warned = false;
  private nextRound: number;
  private intentTimer: number | null = null;

  constructor(
    private readonly session: SessionRecord,
    private readonly options: ControllerOptions,
  ) {
    this.nextRound = Math.min(options.nextRound, session.plan.length);
    this.state = {
      stage: this.allRecorded ? "review" : "preflight",
      roundIndex: Math.min(this.nextRound, session.plan.length - 1),
      remainingMs: null,
      totalMs: null,
      opening: false,
      micError: null,
      needsTap: false,
      lastTakeId: null,
      reviewOver: false,
    };
  }

  /* ---------------- subscription ---------------- */

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): RunnerState => this.state;

  private patch(change: Partial<RunnerState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private get allRecorded(): boolean {
    return this.nextRound >= this.session.plan.length;
  }

  /** Read through a method, because the stage can change while an action waits for the device or the disk. */
  private currentStage(): Stage {
    return this.state.stage;
  }

  /* ---------------- lifecycle ---------------- */

  /** Called when the screen appears. */
  attach(): void {
    if (this.state.stage === "review") {
      void completeSession(this.session.id).catch(() => {});
      if (this.deadline !== null) this.startTimer();
    }
  }

  /**
   * Called when the screen goes away. Releases the microphone and the screen
   * lock. A session that was under way goes back to its start screen, from
   * where it can be continued with the takes already saved.
   */
  detach(): void {
    this.stopTimer();
    this.releaseDevices();
    if (this.intentTimer !== null) {
      window.clearTimeout(this.intentTimer);
      this.intentTimer = null;
    }
    const { stage } = this.state;
    if (stage !== "review" && stage !== "done" && stage !== "preflight") {
      this.deadline = null;
      this.busy = false;
      this.state = {
        ...this.state,
        stage: this.allRecorded ? "review" : "preflight",
        roundIndex: Math.min(this.nextRound, this.session.plan.length - 1),
        remainingMs: null,
        totalMs: null,
        opening: false,
        needsTap: false,
      };
    }
  }

  private releaseDevices(): void {
    this.mic?.close();
    this.mic = null;
    this.lock?.release();
    this.lock = null;
  }

  private startTimer(): void {
    if (this.timer === null) this.timer = window.setInterval(this.tick, TICK_MS);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  /* ---------------- the clock ---------------- */

  private enter(stage: Stage, durationMs: number | null, roundIndex: number): void {
    this.deadline = durationMs === null ? null : performance.now() + durationMs;
    this.patch({ stage, roundIndex, remainingMs: durationMs, totalMs: durationMs, needsTap: false });
  }

  private tick = (): void => {
    if (this.deadline === null) return;
    const remaining = this.deadline - performance.now();
    if (remaining <= 0) {
      this.onDeadline();
      return;
    }
    if (this.state.stage === "round" && !this.warned && remaining <= 10_000) {
      this.warned = true;
      buzz(60);
    }
    this.patch({ remainingMs: remaining });
  };

  private onDeadline(): void {
    switch (this.state.stage) {
      case "prep":
        this.beginRound(0);
        break;
      case "starting":
        this.startRecording();
        break;
      case "round":
        void this.finishRound();
        break;
      case "breather":
        this.beginRound(this.state.roundIndex);
        break;
      case "review":
        this.deadline = null;
        this.stopTimer();
        this.patch({ remainingMs: 0, reviewOver: true });
        break;
      default:
        this.deadline = null;
    }
  }

  /* ---------------- actions from taps ---------------- */

  /** Asks for the microphone and starts or continues the session. Call from a tap. */
  async start(): Promise<void> {
    if (this.state.opening || this.state.stage !== "preflight") return;
    this.patch({ opening: true, micError: null });
    if (!(await this.openMic())) return;

    this.lock = createScreenLock();
    this.lock.acquire();
    void requestPersistentStorage();
    this.startTimer();
    this.patch({ opening: false });

    if (this.allRecorded) {
      await this.enterReview();
    } else if (this.nextRound === 0) {
      this.enter("prep", this.options.prepSec * 1000, 0);
    } else {
      this.enter("breather", BREATHER_SEC * 1000, this.nextRound);
    }
  }

  private async openMic(): Promise<boolean> {
    try {
      if (!this.mic) {
        this.mic = new MicSession();
        this.mic.onInterrupted = this.handleInterrupted;
      }
      await this.mic.open();
      return true;
    } catch (error) {
      const failure = error instanceof MicError ? error : new MicError("unknown", MIC_HELP.unknown);
      this.patch({ opening: false, micError: failure.message });
      return false;
    }
  }

  /** Ends the preparation early. */
  ready(): void {
    if (this.state.stage === "prep") this.beginRound(0);
  }

  /** Skips the rest of the break, or continues after the microphone was interrupted. Call from a tap. */
  async startNow(): Promise<void> {
    if (this.state.stage !== "breather" || this.state.opening) return;
    if (!this.mic?.isOpen) {
      this.patch({ opening: true, micError: null });
      if (!(await this.openMic())) return;
      this.patch({ opening: false });
    }
    this.beginRound(this.state.roundIndex);
  }

  /** Ends the current take early. */
  done(): void {
    if (this.state.stage === "round") void this.finishRound();
  }

  finishReview(): void {
    if (this.state.stage !== "review") return;
    this.deadline = null;
    this.stopTimer();
    if (this.options.soundCues) playDoneCue();
    this.patch({ stage: "done", remainingMs: null, totalMs: null });
  }

  /** Saves the one-sentence point typed during preparation, shortly after typing stops. */
  setIntent(text: string): void {
    if (this.intentTimer !== null) window.clearTimeout(this.intentTimer);
    this.intentTimer = window.setTimeout(() => {
      this.intentTimer = null;
      void updateSession(this.session.id, { intent: text.trim().slice(0, 300) || undefined }).catch(() => {});
    }, 400);
  }

  /** Input level from 0 to 1 for the live meter. */
  level = (): number => this.mic?.level() ?? 0;

  /* ---------------- rounds ---------------- */

  private waitForTap(roundIndex: number): void {
    this.deadline = null;
    this.patch({ stage: "breather", roundIndex, remainingMs: null, totalMs: null, needsTap: true });
  }

  private beginRound(index: number): void {
    if (!this.mic?.isOpen) {
      this.waitForTap(index);
      return;
    }
    if (this.options.soundCues) playCue(this.mic.audioContext, "start");
    // The recording starts once the cue has finished, so it is not on the tape.
    this.enter("starting", this.options.soundCues ? CUE_MS.start + 60 : 120, index);
  }

  private startRecording(): void {
    const index = this.state.roundIndex;
    const round = this.session.plan[index];
    try {
      if (!this.mic?.isOpen) throw new Error("microphone not open");
      this.mic.startTake();
    } catch {
      this.waitForTap(index);
      return;
    }
    this.warned = false;
    buzz(30);
    this.enter("round", round.durationSec * 1000, index);
  }

  private async finishRound(): Promise<void> {
    if (this.state.stage !== "round" || this.busy) return;
    this.busy = true;
    const index = this.state.roundIndex;
    const round = this.session.plan[index];
    this.deadline = null;
    this.patch({ stage: "saving", remainingMs: null, totalMs: null });

    try {
      const mic = this.mic;
      if (!mic) throw new Error("microphone released");
      const recording = await mic.stopTake();
      if (this.options.soundCues && mic.isOpen) playCue(mic.audioContext, "end");
      buzz([40, 60, 40]);

      const audio = await recording.blob.arrayBuffer();
      const usable = audio.byteLength >= MIN_RECORDING_BYTES;
      const take: TakeRecord = {
        id: newId(),
        sessionId: this.session.id,
        roundIndex: index,
        kind: round.kind,
        title: round.title,
        prompt: round.prompt,
        durationMs: Math.round(recording.durationMs),
        mimeType: recording.mimeType,
        sizeBytes: audio.byteLength,
        createdAt: Date.now(),
        status: usable ? "recorded" : "error",
        hasAudio: usable,
        ...(usable
          ? {}
          : {
              error: {
                stage: "transcribe" as const,
                code: "empty_recording",
                message: "Nothing was recorded. Check that the microphone is not muted.",
              },
            }),
      };
      if (usable) {
        await saveTake(take, audio);
        enqueueTake(take.id);
      } else {
        await getDb().takes.put(take);
      }
      this.nextRound = Math.max(this.nextRound, index + 1);
      this.patch({ lastTakeId: take.id });
    } catch (error) {
      console.error("[session] the take could not be saved", error);
      this.nextRound = Math.max(this.nextRound, index + 1);
    } finally {
      this.busy = false;
    }

    // The screen may have gone away while the take was being saved.
    if (this.currentStage() !== "saving") return;

    if (index + 1 >= this.session.plan.length) {
      await this.enterReview();
    } else if (this.mic?.isOpen) {
      this.enter("breather", BREATHER_SEC * 1000, index + 1);
    } else {
      this.waitForTap(index + 1);
    }
  }

  private async enterReview(): Promise<void> {
    this.releaseDevices();
    await completeSession(this.session.id).catch(() => {});
    this.startTimer();
    this.enter("review", REVIEW_SEC * 1000, this.session.plan.length - 1);
  }

  private handleInterrupted = (): void => {
    // In a round, keep what was recorded and move on. Elsewhere the next
    // round start notices that the microphone is gone and asks for a tap.
    if (this.state.stage === "round") void this.finishRound();
  };
}

/** The end-of-session sound. The session's own audio context is gone by then, so it uses a fresh one. */
function playDoneCue(): void {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const context = new Ctor();
    playCue(context, "done");
    window.setTimeout(() => void context.close().catch(() => {}), CUE_MS.done + 400);
  } catch {
    // Sound is optional.
  }
}

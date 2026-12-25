/**
 * Microphone handling for a practice session.
 *
 * The rules this follows come from how phones behave, iPhone above all:
 *  - The microphone is requested once, from a tap, and the same stream is kept
 *    for the whole session. Installed web apps on iOS ask for permission again
 *    on every new request, and a request outside a tap can be refused silently.
 *  - The audio context is created inside that same tap, before anything is
 *    awaited, or it starts suspended and stays silent.
 *  - WebM/Opus is preferred and MP4/AAC is the fallback. Current Safari records
 *    both; some iOS releases produced broken MP4 files.
 *  - A take is recorded in one piece and handed over when it stops.
 */

export type MicErrorCode = "unsupported" | "insecure" | "denied" | "no-device" | "in-use" | "unknown";

export class MicError extends Error {
  readonly code: MicErrorCode;
  constructor(code: MicErrorCode, message: string) {
    super(message);
    this.name = "MicError";
    this.code = code;
  }
}

export const MIC_HELP: Record<MicErrorCode, string> = {
  unsupported: "This browser cannot record audio. Try the current version of Safari, Chrome, Edge or Firefox.",
  insecure: "Recording needs a secure connection. Open the app over https.",
  denied:
    "Microphone access was blocked. Allow the microphone for this site in your browser or phone settings, then try again.",
  "no-device": "No microphone was found. Plug one in or check your sound settings.",
  "in-use": "The microphone is busy in another app. Close the other app and try again.",
  unknown: "The microphone could not be started. Try again.",
};

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

/** The best recording format this browser supports, or undefined to let the browser choose. */
export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type));
}

export interface RecordedTake {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

function toMicError(error: unknown): MicError {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return new MicError("denied", MIC_HELP.denied);
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return new MicError("no-device", MIC_HELP["no-device"]);
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return new MicError("in-use", MIC_HELP["in-use"]);
    default:
      return new MicError("unknown", MIC_HELP.unknown);
  }
}

export class MicSession {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private samples: Uint8Array<ArrayBuffer> | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private muteTimer: number | null = null;
  private interrupted = false;

  /** Called when the microphone is taken away mid-session, for example by a phone call. */
  onInterrupted: (() => void) | null = null;

  static get supported(): boolean {
    return (
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    );
  }

  get isOpen(): boolean {
    return !!this.stream && this.stream.getAudioTracks().some((t) => t.readyState === "live") && !this.interrupted;
  }

  get isRecording(): boolean {
    return !!this.recorder && this.recorder.state === "recording";
  }

  /** The audio context of the session, for playing cues. */
  get audioContext(): AudioContext | null {
    return this.context;
  }

  /**
   * Asks for the microphone. Call this directly from a click handler.
   * Calling it again while the microphone is live does nothing.
   */
  async open(): Promise<void> {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      throw new MicError("insecure", MIC_HELP.insecure);
    }
    if (!MicSession.supported) throw new MicError("unsupported", MIC_HELP.unsupported);
    if (this.isOpen) return;
    this.releaseStream();

    // Created synchronously inside the tap, before the first await.
    const Ctor = audioContextCtor();
    if (!this.context && Ctor) {
      try {
        this.context = new Ctor();
      } catch {
        this.context = null;
      }
    }
    if (this.context && this.context.state === "suspended") void this.context.resume().catch(() => {});

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        video: false,
      });
    } catch (error) {
      throw toMicError(error);
    }
    this.interrupted = false;

    const track = this.stream.getAudioTracks()[0];
    if (track) {
      track.addEventListener("ended", this.handleEnded);
      track.addEventListener("mute", this.handleMute);
      track.addEventListener("unmute", this.handleUnmute);
    }

    if (this.context) {
      try {
        const source = this.context.createMediaStreamSource(this.stream);
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.6;
        source.connect(this.analyser);
        this.samples = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      } catch {
        this.analyser = null;
      }
    }
  }

  /** Starts recording a take on the open microphone. */
  startTake(): void {
    if (!this.stream || !this.isOpen) throw new MicError("unknown", "The microphone is not ready.");
    if (this.recorder) this.discardTake();

    const mimeType = pickMimeType();
    const options: MediaRecorderOptions = {
      // Speech does not need more. A two-minute take stays well under 1 MB.
      audioBitsPerSecond: mimeType?.includes("mp4") ? 64_000 : 40_000,
    };
    if (mimeType) options.mimeType = mimeType;

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(this.stream, options);
    } catch {
      // Some browsers reject the options. Their defaults still work.
      recorder = new MediaRecorder(this.stream);
    }
    this.chunks = [];
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    });
    recorder.start();
    this.recorder = recorder;
    this.startedAt = performance.now();
  }

  /** Milliseconds since the current take started. */
  elapsedMs(): number {
    return this.recorder ? performance.now() - this.startedAt : 0;
  }

  /** Stops the take and returns the recording. */
  stopTake(): Promise<RecordedTake> {
    const recorder = this.recorder;
    if (!recorder) return Promise.reject(new MicError("unknown", "No take is being recorded."));
    const durationMs = performance.now() - this.startedAt;

    return new Promise<RecordedTake>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        const mimeType = recorder.mimeType || this.chunks[0]?.type || "audio/webm";
        const blob = new Blob(this.chunks, { type: mimeType });
        this.chunks = [];
        if (this.recorder === recorder) this.recorder = null;
        resolve({ blob, mimeType, durationMs });
      };
      recorder.addEventListener("stop", finish, { once: true });
      if (recorder.state === "inactive") {
        finish();
        return;
      }
      try {
        recorder.stop();
      } catch {
        finish();
      }
      // Safety net: if the browser never fires "stop", hand over what we have.
      window.setTimeout(finish, 3000);
    });
  }

  /** Stops the current take and throws the recording away. */
  discardTake(): void {
    const recorder = this.recorder;
    this.recorder = null;
    this.chunks = [];
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Already stopped.
      }
    }
  }

  /** Input level from 0 (silence) to 1 (loud), for the live meter. */
  level(): number {
    if (!this.analyser || !this.samples) return 0;
    this.analyser.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const v = (this.samples[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.samples.length);
    // Speech sits around 0.02 to 0.2 RMS. Stretch that range over 0..1.
    return Math.min(1, Math.max(0, (rms - 0.008) / 0.18));
  }

  /** Releases the microphone and the audio context. Safe to call more than once. */
  close(): void {
    this.discardTake();
    this.releaseStream();
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
    }
    this.onInterrupted = null;
  }

  private releaseStream(): void {
    if (this.muteTimer !== null) {
      window.clearTimeout(this.muteTimer);
      this.muteTimer = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.removeEventListener("ended", this.handleEnded);
        track.removeEventListener("mute", this.handleMute);
        track.removeEventListener("unmute", this.handleUnmute);
        track.stop();
      }
      this.stream = null;
    }
    this.analyser = null;
    this.samples = null;
  }

  private handleEnded = (): void => {
    this.interrupt();
  };

  private handleMute = (): void => {
    // A short mute happens when the audio route changes. A long one means the
    // system took the microphone (a call, another app, the app in the background).
    if (this.muteTimer !== null) return;
    this.muteTimer = window.setTimeout(() => {
      this.muteTimer = null;
      this.interrupt();
    }, 1500);
  };

  private handleUnmute = (): void => {
    if (this.muteTimer !== null) {
      window.clearTimeout(this.muteTimer);
      this.muteTimer = null;
    }
  };

  private interrupt(): void {
    if (this.interrupted) return;
    this.interrupted = true;
    this.onInterrupted?.();
  }
}

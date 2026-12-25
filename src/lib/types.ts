/**
 * Shared domain types. Everything here is plain data so it can cross the
 * client/server boundary and be stored on the device as-is.
 */

export type FrameworkId = "bluf" | "prep" | "star" | "wsn" | "pyramid" | "psb";

export interface FrameworkPart {
  /** Stable key, also used by the AI coach to report coverage. */
  key: string;
  label: string;
  /** One-line reminder shown while speaking. */
  cue: string;
}

export interface Framework {
  id: FrameworkId;
  name: string;
  longName: string;
  tagline: string;
  bestFor: string;
  parts: FrameworkPart[];
  /** What "leading with the point" means for this structure. */
  upfront: string;
  /** A sentence starter that gets the speaker going. */
  opener: string;
}

export type ScenarioCategory =
  | "updates"
  | "asks"
  | "bad-news"
  | "recommendations"
  | "pushback"
  | "stories"
  | "pitches"
  | "people"
  | "presence";

export interface Scenario {
  id: string;
  category: ScenarioCategory;
  title: string;
  /** The situation and who is listening. */
  situation: string;
  /** What the speaker has to deliver. */
  task: string;
  framework: FrameworkId;
  /** A follow-up challenge used for the third round. */
  curveball: string;
  /** True when the user typed the topic themselves. */
  custom?: boolean;
}

export type RoundKind = "first" | "sharpen" | "curveball";

export interface RoundPlan {
  index: number;
  kind: RoundKind;
  title: string;
  /** Short instruction for this round. */
  instruction: string;
  /** The thing to respond to. */
  prompt: string;
  /** Hard stop, in seconds. */
  durationSec: number;
  /** A good length to aim for, in seconds. */
  targetSec: number;
}

/* ------------------------------------------------------------------ */
/* Transcripts                                                         */
/* ------------------------------------------------------------------ */

export interface Word {
  /** The word as transcribed, with punctuation and capitalisation. */
  text: string;
  /** Seconds from the start of the recording. */
  start: number;
  end: number;
  confidence?: number;
}

export interface Transcript {
  text: string;
  words: Word[];
  /** Length of the audio in seconds, as reported by the provider or the client. */
  durationSec: number;
  provider: string;
  model?: string;
  /** True when the words come with usable timestamps. */
  hasTimings: boolean;
  /** True when this is sample text from demo mode, not the user's speech. */
  demo?: boolean;
}

/* ------------------------------------------------------------------ */
/* Delivery analysis (computed on the device, no AI involved)          */
/* ------------------------------------------------------------------ */

export type MarkerType = "hesitation" | "crutch" | "hedge";

export interface Marker {
  type: MarkerType;
  /** Normalised phrase, for example "um" or "you know". */
  label: string;
  /** Index of the first word of the phrase. */
  start: number;
  /** Index of the last word of the phrase (inclusive). */
  end: number;
}

export interface Sentence {
  index: number;
  text: string;
  startWord: number;
  endWord: number;
  startSec: number;
  endSec: number;
}

export type PaceBand = "too-slow" | "slow" | "on-pace" | "fast" | "too-fast";

export interface DeliveryMetrics {
  /** Words spoken, not counting hesitation sounds like "um". */
  wordCount: number;
  /** Seconds from the first word to the last word. */
  speakingSec: number;
  /** Length of the recording. */
  durationSec: number;
  /** Words per minute, or null when the take is too short to measure. */
  wpm: number | null;
  paceBand: PaceBand | null;
  /** Hesitations plus crutch words. */
  fillerCount: number;
  fillersPerMin: number | null;
  /** Count per phrase, sorted by the caller when displayed. */
  fillerBreakdown: Record<string, number>;
  hedgeCount: number;
  hedgeBreakdown: Record<string, number>;
  /** Silences of two seconds or more between words. */
  longPauses: number;
  longestPauseSec: number;
  /** Silence before the first word. */
  leadInSec: number;
  sentenceCount: number;
  /** Average sentence length in words. */
  avgSentenceWords: number;
  /** True when there is too little speech to judge. */
  tooShort: boolean;
}

/* ------------------------------------------------------------------ */
/* Coaching                                                            */
/* ------------------------------------------------------------------ */

export interface PartCoverage {
  key: string;
  covered: boolean;
  note: string;
}

export interface CoachFix {
  issue: string;
  tryInstead: string;
}

export interface CoachScores {
  /** Each is 1 (weak) to 5 (excellent). */
  structure: number;
  clarity: number;
  concision: number;
  presence: number;
}

export interface Coaching {
  /** "ai" when a language model wrote it, "rules" for the built-in fallback. */
  source: "ai" | "rules";
  provider?: string;
  model?: string;
  /** The main point the coach heard, in one sentence. */
  coreMessage: string | null;
  /** Whether the main point landed in the opening. Null when it cannot be judged. */
  bottomLineFirst: boolean | null;
  /** Index of the sentence where the main point first lands. */
  bottomLineSentence: number | null;
  frameworkParts: PartCoverage[];
  scores: CoachScores | null;
  strength: string | null;
  fixes: CoachFix[];
  /** One cue to carry into the next take. */
  nextFocus: string;
  /** The same message, said the way an executive would. Null in rules mode. */
  rewrite: string | null;
  /** True when the coaching is sample content from demo mode. */
  demo?: boolean;
}

export interface TakeScore {
  /** 0 to 100. */
  overall: number;
  /** 0 to 100, from pace and fillers. */
  delivery: number;
  /** 0 to 100, from the coach's scores. Null without AI coaching. */
  message: number | null;
  /** True when only delivery could be scored. */
  deliveryOnly: boolean;
}

/* ------------------------------------------------------------------ */
/* Stored records                                                      */
/* ------------------------------------------------------------------ */

export type TakeStatus =
  | "recorded"
  | "transcribing"
  | "transcribed"
  | "coaching"
  | "done"
  | "error";

export interface TakeError {
  stage: "transcribe" | "coach";
  code: string;
  message: string;
}

export interface TakeRecord {
  id: string;
  sessionId: string;
  roundIndex: number;
  kind: RoundKind;
  title: string;
  prompt: string;
  /** Length of the recording in milliseconds, measured on the device. */
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  status: TakeStatus;
  transcript?: Transcript;
  delivery?: DeliveryMetrics;
  markers?: Marker[];
  coaching?: Coaching;
  score?: TakeScore;
  error?: TakeError;
  /** False once the recording has been pruned to save space. */
  hasAudio: boolean;
}

export interface AudioRecord {
  takeId: string;
  /** Raw bytes. Stored as an ArrayBuffer because WebKit is unreliable with Blobs in IndexedDB. */
  data: ArrayBuffer;
  mimeType: string;
  createdAt: number;
}

export interface SessionSummary {
  overall: number | null;
  wpm: number | null;
  fillersPerMin: number | null;
  /** Overall score of the first and the best scored take, to show progress inside one session. */
  firstScore: number | null;
  bestScore: number | null;
  takesDone: number;
  deliveryOnly: boolean;
}

export interface SessionRecord {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  dateKey: string;
  startedAt: number;
  /** Set when every round was recorded and the review was reached. */
  completedAt: number | null;
  scenario: Scenario;
  plan: RoundPlan[];
  /** The one-sentence point the user typed while preparing, if any. */
  intent?: string;
  summary: SessionSummary | null;
  /** The cue to carry into the next session. */
  focusForNext: string | null;
  demo?: boolean;
}

export interface Settings {
  /** Free text about the user's role, passed to the coach for relevance. */
  profile: string;
  roundSec: 60 | 90 | 120;
  prepSec: 30 | 60;
  /** Categories to draw daily scenarios from. Empty means all. */
  categories: ScenarioCategory[];
  soundCues: boolean;
  /** Days to keep recordings. 0 keeps them until deleted by hand. */
  audioRetentionDays: 0 | 7 | 30 | 90;
  /** Access code for the server routes, when the deployment requires one. */
  passcode: string;
}

/* ------------------------------------------------------------------ */
/* API contracts                                                       */
/* ------------------------------------------------------------------ */

export interface ServerStatus {
  /** True when no real speech-to-text is configured and sample transcripts are returned. */
  demo: boolean;
  stt: { provider: string; model: string | null };
  coach: { provider: string; model: string | null };
  passcodeRequired: boolean;
  /** Whether the passcode sent with this request was accepted. */
  authorized: boolean;
  /** Set when the server's provider settings are inconsistent. Names settings, never values. */
  configError?: string;
}

export interface EvaluateRequest {
  scenario: Pick<Scenario, "title" | "situation" | "task" | "category">;
  frameworkId: FrameworkId;
  round: {
    kind: RoundKind;
    number: number;
    of: number;
    prompt: string;
    limitSec: number;
    targetSec: number;
  };
  /** Sentences of the transcript, in order. */
  sentences: string[];
  delivery: {
    wpm: number | null;
    fillersPerMin: number | null;
    fillerCount: number;
    hedgeCount: number;
    topFillers: string[];
    topHedges: string[];
    speakingSec: number;
    wordCount: number;
  };
  previous?: {
    coreMessage: string | null;
    nextFocus: string;
    overall: number | null;
  };
  /** The point the user said they wanted to make, typed before speaking. */
  intendedPoint?: string;
  profile?: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

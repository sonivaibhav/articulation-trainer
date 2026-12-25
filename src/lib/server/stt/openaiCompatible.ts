import type { Transcript } from "../../types";
import type { SttConfig } from "../config";
import { fetchUpstream, upstreamFailure } from "../http";
import { normalizeToken } from "../../analysis/text";
import { whisperToTranscript } from "./normalize";
import type { SttInput } from "./index";

type OpenAiSttConfig = Extract<SttConfig, { provider: "openai-compatible" }>;

/**
 * Whisper tidies speech up by default and drops hesitations. A prompt written
 * in a hesitant style makes it far more likely to keep them, which this app
 * needs in order to count filler words.
 */
const VERBATIM_PROMPT =
  "Umm, let me think, like, hmm... Okay, so, uh, here's what I'm, you know, thinking. Um, I mean, it's kind of, uh, like that.";

const EXTENSIONS: [pattern: RegExp, extension: string][] = [
  [/webm/, "webm"],
  [/mp4|m4a|aac/, "m4a"],
  [/ogg|opus/, "ogg"],
  [/mpeg|mp3/, "mp3"],
  [/wav/, "wav"],
  [/flac/, "flac"],
];

function normalized(text: string): string {
  return text.split(/\s+/).map(normalizeToken).filter(Boolean).join(" ");
}

/**
 * On silence Whisper sometimes returns the prompt itself. Speech the user
 * never said must not be counted against them, so such a result is treated as
 * "no speech".
 */
export function isPromptEcho(text: string): boolean {
  const said = normalized(text);
  if (!said) return false;
  const prompt = normalized(VERBATIM_PROMPT);
  const words = said.split(" ").length;
  return words >= 3 && prompt.includes(said);
}

/** These APIs work out the audio format from the file name, so it has to match. */
export function fileNameFor(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  const found = EXTENSIONS.find(([pattern]) => pattern.test(lower));
  return `take.${found ? found[1] : "webm"}`;
}

/**
 * Transcription through any service that implements OpenAI's
 * `/audio/transcriptions` endpoint, for example Groq or OpenAI itself.
 */
export async function transcribeWithOpenAiCompatible(config: OpenAiSttConfig, input: SttInput): Promise<Transcript> {
  const form = new FormData();
  form.append("file", new Blob([input.audio], { type: input.mimeType.split(";")[0] }), fileNameFor(input.mimeType));
  form.append("model", config.model);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("language", config.language);
  form.append("temperature", "0");
  form.append("prompt", VERBATIM_PROMPT);

  const response = await fetchUpstream(
    "speech-to-text",
    `${config.baseUrl}/audio/transcriptions`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" },
      body: form,
    },
    60_000,
  );

  if (!response.ok) {
    throw upstreamFailure("speech-to-text", response.status, await response.text().catch(() => ""));
  }
  const transcript = whisperToTranscript(await response.json(), config.label, config.model, input.durationSec);
  if (isPromptEcho(transcript.text)) return { ...transcript, text: "", words: [], hasTimings: false };
  return transcript;
}

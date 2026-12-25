import type { Transcript } from "../../types";
import type { SttConfig } from "../config";
import { fetchUpstream, upstreamFailure } from "../http";
import { deepgramToTranscript } from "./normalize";
import type { SttInput } from "./index";

type DeepgramConfig = Extract<SttConfig, { provider: "deepgram" }>;

const ENDPOINT = "https://api.deepgram.com/v1/listen";

/**
 * Deepgram pre-recorded transcription.
 *
 * `filler_words=true` keeps "um" and "uh" in the transcript, which most
 * speech-to-text services remove. `smart_format` adds punctuation and writes
 * numbers the way people read them. The audio is sent as the raw request body.
 */
export async function transcribeWithDeepgram(config: DeepgramConfig, input: SttInput): Promise<Transcript> {
  const params = new URLSearchParams({
    model: config.model,
    language: config.language,
    smart_format: "true",
    punctuate: "true",
    filler_words: "true",
  });
  if (config.mipOptOut) params.set("mip_opt_out", "true");

  const response = await fetchUpstream(
    "speech-to-text",
    `${ENDPOINT}?${params.toString()}`,
    {
      method: "POST",
      headers: {
        Authorization: `Token ${config.apiKey}`,
        "Content-Type": input.mimeType,
        Accept: "application/json",
      },
      body: input.audio,
    },
    60_000,
  );

  if (!response.ok) {
    throw upstreamFailure("speech-to-text", response.status, await response.text().catch(() => ""));
  }
  return deepgramToTranscript(await response.json(), config.model, input.durationSec);
}

import type { RoundKind, Transcript } from "../../types";
import type { SttConfig } from "../config";
import { transcribeWithDeepgram } from "./deepgram";
import { transcribeWithMock } from "./mock";
import { transcribeWithOpenAiCompatible } from "./openaiCompatible";

export interface SttInput {
  audio: ArrayBuffer;
  /** Full MIME type from the recorder, for example "audio/webm;codecs=opus". */
  mimeType: string;
  /** Length of the recording as measured on the device. */
  durationSec: number;
  /** Only used by demo mode, to pick a fitting sample. */
  roundKind: RoundKind;
}

export async function transcribe(config: SttConfig, input: SttInput): Promise<Transcript> {
  switch (config.provider) {
    case "deepgram":
      return transcribeWithDeepgram(config, input);
    case "openai-compatible":
      return transcribeWithOpenAiCompatible(config, input);
    case "mock":
      return transcribeWithMock(input);
  }
}

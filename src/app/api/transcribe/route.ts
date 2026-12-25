import { ConfigError, getSttConfig } from "@/lib/server/config";
import { TRANSCRIBE_RULE, assertAllowed } from "@/lib/server/guard";
import { ApiFailure, jsonResponse, toErrorResponse } from "@/lib/server/http";
import { transcribe } from "@/lib/server/stt";
import type { RoundKind } from "@/lib/types";

export const maxDuration = 60;

/** A two-minute take is about 1 MB. This leaves room and stays under common serverless body limits. */
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MAX_DURATION_SEC = 10 * 60;
const KINDS: RoundKind[] = ["first", "sharpen", "curveball"];

function isAudioType(mimeType: string): boolean {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  return base.startsWith("audio/") || base === "video/webm" || base === "video/mp4";
}

/**
 * Transcribes one take. The request body is the recording itself; details
 * travel in headers:
 *   Content-Type   the recorder's MIME type
 *   X-Duration-Ms  length of the recording measured on the device
 *   X-Round-Kind   first | sharpen | curveball (only used by demo mode)
 */
export async function POST(request: Request): Promise<Response> {
  try {
    assertAllowed(request, TRANSCRIBE_RULE);

    const mimeType = request.headers.get("content-type") ?? "";
    if (!isAudioType(mimeType)) {
      throw new ApiFailure(415, "unsupported_media", "The recording is not in an audio format the server accepts.");
    }
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > MAX_AUDIO_BYTES) {
      throw new ApiFailure(413, "too_large", "The recording is too large to transcribe.");
    }

    const audio = await request.arrayBuffer();
    if (audio.byteLength === 0) throw new ApiFailure(400, "empty_audio", "The recording is empty.");
    if (audio.byteLength > MAX_AUDIO_BYTES) {
      throw new ApiFailure(413, "too_large", "The recording is too large to transcribe.");
    }

    const durationMs = Number(request.headers.get("x-duration-ms") ?? "0");
    const durationSec =
      Number.isFinite(durationMs) && durationMs > 0 ? Math.min(MAX_DURATION_SEC, durationMs / 1000) : 0;
    const kindHeader = request.headers.get("x-round-kind") as RoundKind | null;
    const roundKind = kindHeader && KINDS.includes(kindHeader) ? kindHeader : "first";

    let config;
    try {
      config = getSttConfig();
    } catch (error) {
      if (error instanceof ConfigError) throw new ApiFailure(503, "not_configured", error.message);
      throw error;
    }

    const transcript = await transcribe(config, { audio, mimeType, durationSec, roundKind });
    return jsonResponse(transcript);
  } catch (error) {
    return toErrorResponse(error, "transcribe");
  }
}

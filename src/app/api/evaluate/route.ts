import { EvaluateRequestSchema, MAX_TRANSCRIPT_CHARS } from "@/lib/coach/schema";
import { ConfigError, getCoachConfig } from "@/lib/server/config";
import { EVALUATE_RULE, assertAllowed } from "@/lib/server/guard";
import { ApiFailure, jsonResponse, toErrorResponse } from "@/lib/server/http";
import { coach } from "@/lib/server/llm";

export const maxDuration = 60;

const MAX_BODY_BYTES = 64 * 1024;

/**
 * Coaches one take. The body is an `EvaluateRequest`: the scenario, the
 * transcript as sentences and the delivery measurements made on the device.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    assertAllowed(request, EVALUATE_RULE);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) throw new ApiFailure(413, "too_large", "The transcript is too long to coach.");

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new ApiFailure(400, "bad_request", "The request was not valid JSON.");
    }
    const parsed = EvaluateRequestSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiFailure(400, "bad_request", "The request is missing something the coach needs.");
    }
    const total = parsed.data.sentences.reduce((sum, s) => sum + s.length, 0);
    if (total > MAX_TRANSCRIPT_CHARS) {
      throw new ApiFailure(413, "too_large", "The transcript is too long to coach.");
    }

    let config;
    try {
      config = getCoachConfig();
    } catch (error) {
      if (error instanceof ConfigError) throw new ApiFailure(503, "not_configured", error.message);
      throw error;
    }

    return jsonResponse(await coach(config, parsed.data));
  } catch (error) {
    return toErrorResponse(error, "evaluate");
  }
}

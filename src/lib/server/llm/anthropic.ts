import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { COACH_SYSTEM_PROMPT, buildCoachUserPrompt } from "../../coach/prompt";
import { CoachOutputSchema, type CoachOutput } from "../../coach/schema";
import type { EvaluateRequest } from "../../types";
import type { CoachConfig } from "../config";
import { ApiFailure } from "../http";

type AnthropicConfig = Extract<CoachConfig, { provider: "anthropic" }>;

/** Room for the model's thinking plus a reply of a few hundred words. */
const MAX_TOKENS = 8000;
const TIMEOUT_MS = 45_000;

let cached: { apiKey: string | null; client: Anthropic } | null = null;

function getClient(apiKey: string | null): Anthropic {
  if (!cached || cached.apiKey !== apiKey) {
    // Without a key the SDK looks for credentials itself: ANTHROPIC_AUTH_TOKEN,
    // or the sign-in that `ant auth login` stored on this machine.
    const credentials = apiKey ? { apiKey } : {};
    cached = { apiKey, client: new Anthropic({ ...credentials, timeout: TIMEOUT_MS, maxRetries: 1 }) };
  }
  return cached.client;
}

/**
 * Models on which a request that is declined by a safety classifier can be
 * re-run on a fallback model inside the same API call. Claude Haiku has no
 * such fallback, so the option is only sent for these.
 */
export function supportsServerFallback(model: string): boolean {
  return /^claude-(?:fable-5|mythos-5|opus-5|sonnet-5-[5-9])/.test(model);
}

/**
 * Asks Claude to coach one take. The reply is constrained to
 * `CoachOutputSchema`, so it arrives parsed and typed.
 */
export async function coachWithAnthropic(config: AnthropicConfig, request: EvaluateRequest): Promise<CoachOutput> {
  const client = getClient(config.apiKey);
  // The rubric is identical for every take, so it is marked for prompt caching.
  const system = [
    { type: "text" as const, text: COACH_SYSTEM_PROMPT, cache_control: { type: "ephemeral" as const } },
  ];
  const messages = [{ role: "user" as const, content: buildCoachUserPrompt(request) }];

  let lastProblem = "no output";
  for (let attempt = 0; attempt < 2; attempt++) {
    let stopReason: string | null;
    let parsed: CoachOutput | null;
    try {
      if (supportsServerFallback(config.model)) {
        const response = await client.beta.messages.parse({
          model: config.model,
          max_tokens: MAX_TOKENS,
          system,
          messages,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: config.effort, format: betaZodOutputFormat(CoachOutputSchema) },
        });
        stopReason = response.stop_reason;
        parsed = response.parsed_output;
      } else {
        const response = await client.messages.parse({
          model: config.model,
          max_tokens: MAX_TOKENS,
          system,
          messages,
          output_config: { effort: config.effort, format: zodOutputFormat(CoachOutputSchema) },
        });
        stopReason = response.stop_reason;
        parsed = response.parsed_output;
      }
    } catch (error) {
      if (error instanceof Anthropic.CredentialsError) {
        // A client keeps a failed credential lookup for good. Drop it, so a later sign-in is picked up.
        cached = null;
        console.error(`[coach] no Claude credentials: ${error.message}`);
        throw new ApiFailure(503, "provider_auth", "The server has no Claude key or sign-in. Check the server settings.");
      }
      if (error instanceof Anthropic.APIError) throw mapApiError(error);
      // parse() throws when the reply is cut off or is not valid JSON.
      lastProblem = error instanceof Error ? error.message : "unreadable reply";
      continue;
    }

    if (stopReason === "refusal") {
      throw new ApiFailure(422, "coach_declined", "The coach could not review this take.");
    }
    if (stopReason === "end_turn" && parsed) return parsed;
    // max_tokens or schema_enforcement_failed: the reply cannot be trusted. Try once more.
    lastProblem = `stop reason ${stopReason ?? "unknown"}`;
  }

  console.error(`[coach] Claude returned no usable coaching (${lastProblem})`);
  throw new ApiFailure(502, "coach_invalid_output", "The coach's reply could not be read. Try again.");
}

function mapApiError(error: InstanceType<typeof Anthropic.APIError>): ApiFailure {
  // Log the provider's message for the operator; never send it to the browser.
  console.error(`[coach] Claude API error ${error.status ?? "network"}: ${error.message}`);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new ApiFailure(502, "provider_auth", "The coach key was rejected. Check the key in the server settings.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ApiFailure(429, "provider_rate_limited", "The coach is busy. Try again in a minute.", {
      "Retry-After": "30",
    });
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new ApiFailure(504, "provider_timeout", "The coach took too long. Try again.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new ApiFailure(502, "provider_unreachable", "Could not reach the coach. Try again.");
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new ApiFailure(502, "provider_model", "The coach model name is not available. Check ANTHROPIC_MODEL.");
  }
  return new ApiFailure(502, "provider_error", "The coach returned an error. Try again.");
}

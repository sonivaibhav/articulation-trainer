import { COACH_SYSTEM_PROMPT, buildCoachUserPrompt, jsonFormatInstructions } from "../../coach/prompt";
import { CoachOutputLooseSchema, coachOutputJsonSchema, type CoachOutputLoose } from "../../coach/schema";
import { partsForRound } from "../../frameworks";
import type { EvaluateRequest } from "../../types";
import type { CoachConfig, CoachStructuredMode } from "../config";
import { ApiFailure, fetchUpstream, upstreamFailure } from "../http";

type OpenAiCoachConfig = Extract<CoachConfig, { provider: "openai-compatible" }>;

type Mode = CoachStructuredMode | "none";

/** Pulls the JSON object out of a model reply that may be wrapped in prose or code fences. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

function responseFormat(mode: Mode): Record<string, unknown> {
  if (mode === "json_schema") {
    return {
      response_format: {
        type: "json_schema",
        json_schema: { name: "take_coaching", strict: true, schema: coachOutputJsonSchema() },
      },
    };
  }
  if (mode === "json_object") return { response_format: { type: "json_object" } };
  return {};
}

function readContent(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: { content?: unknown } } | null)?.message;
  const content = message?.content;
  if (typeof content === "string") return content;
  // Some services return the content as a list of parts.
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "object" && part !== null ? (part as { text?: unknown }).text : null))
      .filter((part): part is string => typeof part === "string")
      .join("");
  }
  return null;
}

/**
 * Coaching through any service that implements OpenAI's chat completions
 * endpoint, such as Groq. These services differ in how well they can enforce
 * an output format, so the request starts with the configured mode and steps
 * down (JSON schema, then "any JSON object", then plain text) when the
 * service rejects one. The reply is validated either way.
 */
export async function coachWithOpenAiCompatible(
  config: OpenAiCoachConfig,
  request: EvaluateRequest,
): Promise<CoachOutputLoose> {
  const partKeys = partsForRound(request.frameworkId, request.round.kind).map((p) => p.key);
  const messages = [
    { role: "system", content: `${COACH_SYSTEM_PROMPT}\n\n${jsonFormatInstructions(partKeys)}` },
    { role: "user", content: buildCoachUserPrompt(request) },
  ];

  const order: Mode[] = ["json_schema", "json_object", "none"];
  const modes = order.slice(order.indexOf(config.structured));
  let lastProblem = "no reply";

  for (let attempt = 0, modeIndex = 0; attempt < 3 && modeIndex < modes.length; attempt++) {
    const mode = modes[modeIndex];
    const response = await fetchUpstream(
      "coach",
      `${config.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ model: config.model, messages, ...responseFormat(mode) }),
      },
      45_000,
    );

    if (response.status === 400 || response.status === 422) {
      // Either the service does not support this output mode, or (in JSON
      // modes) the model failed to produce valid output. Step down and retry.
      lastProblem = `${response.status}: ${(await response.text().catch(() => "")).slice(0, 300)}`;
      if (mode === "none") break;
      modeIndex++;
      continue;
    }
    if (!response.ok) {
      throw upstreamFailure("coach", response.status, await response.text().catch(() => ""));
    }

    const content = readContent(await response.json().catch(() => null));
    const parsed = content ? CoachOutputLooseSchema.safeParse(extractJson(content)) : null;
    if (parsed?.success) return parsed.data;
    lastProblem = parsed ? "reply did not match the expected format" : "empty reply";
    // Same mode once more: an invalid reply is usually a one-off.
  }

  console.error(`[coach] ${config.label} returned no usable coaching (${lastProblem})`);
  throw new ApiFailure(502, "coach_invalid_output", "The coach's reply could not be read. Try again.");
}

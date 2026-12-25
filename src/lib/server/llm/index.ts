import { toCoaching } from "../../coach/schema";
import { partsForRound } from "../../frameworks";
import type { Coaching, EvaluateRequest } from "../../types";
import type { CoachConfig } from "../config";
import { ApiFailure } from "../http";
import { coachWithAnthropic } from "./anthropic";
import { coachWithMock } from "./mock";
import { coachWithOpenAiCompatible } from "./openaiCompatible";

/** Runs the configured coach and returns coaching in the app's own shape. */
export async function coach(config: CoachConfig, request: EvaluateRequest): Promise<Coaching> {
  const context = {
    parts: partsForRound(request.frameworkId, request.round.kind),
    sentenceCount: request.sentences.length,
  };

  switch (config.provider) {
    case "anthropic":
      return toCoaching(await coachWithAnthropic(config, request), {
        ...context,
        provider: "anthropic",
        model: config.model,
      });
    case "openai-compatible":
      return toCoaching(await coachWithOpenAiCompatible(config, request), {
        ...context,
        provider: config.label,
        model: config.model,
      });
    case "mock":
      return toCoaching(await coachWithMock(request), { ...context, provider: "demo", demo: true });
    case "rules":
      // The built-in coach runs on the device and needs no server call.
      throw new ApiFailure(409, "coach_not_configured", "No AI coach is configured on the server.");
  }
}

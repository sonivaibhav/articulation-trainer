/**
 * Reads provider settings from environment variables.
 *
 * Everything is optional. With nothing set the app runs in demo mode: it
 * records and stores takes, and returns sample transcripts and sample coaching
 * that are clearly labelled as such.
 *
 * This module must only be imported from server code.
 */

type Env = Record<string, string | undefined>;

export type SttConfig =
  | { provider: "deepgram"; apiKey: string; model: string; language: string; mipOptOut: boolean }
  | { provider: "openai-compatible"; label: string; baseUrl: string; apiKey: string; model: string; language: string }
  | { provider: "mock"; model: null };

export type CoachStructuredMode = "json_schema" | "json_object";

export type CoachConfig =
  | {
      provider: "anthropic";
      /** Null means: let the Claude SDK use the sign-in that `ant auth login` keeps on this machine. */
      apiKey: string | null;
      model: string;
      effort: AnthropicEffort;
    }
  | {
      provider: "openai-compatible";
      label: string;
      baseUrl: string;
      apiKey: string;
      model: string;
      structured: CoachStructuredMode;
    }
  | { provider: "rules"; model: null }
  | { provider: "mock"; model: null };

export type AnthropicEffort = "low" | "medium" | "high" | "xhigh" | "max";

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export const DEFAULTS = {
  deepgramModel: "nova-3",
  groqSttModel: "whisper-large-v3-turbo",
  groqCoachModel: "openai/gpt-oss-120b",
  /** The current low-cost Claude model. Override with ANTHROPIC_MODEL. */
  anthropicModel: "claude-haiku-5-5",
  /** Lower it to "low" for faster feedback, raise it for more careful coaching. */
  anthropicEffort: "medium" as AnthropicEffort,
  language: "en",
} as const;

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function isTrue(value: string | undefined): boolean {
  return value !== undefined && ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export class ConfigError extends Error {}

export function getSttConfig(env: Env = process.env): SttConfig {
  const choice = read(env, "STT_PROVIDER")?.toLowerCase();
  const language = read(env, "STT_LANGUAGE") ?? DEFAULTS.language;
  const deepgramKey = read(env, "DEEPGRAM_API_KEY");
  const groqKey = read(env, "GROQ_API_KEY");
  const customUrl = read(env, "STT_BASE_URL");
  const customKey = read(env, "STT_API_KEY");
  const customModel = read(env, "STT_MODEL");

  const deepgram = (): SttConfig => {
    if (!deepgramKey) throw new ConfigError("STT_PROVIDER is deepgram but DEEPGRAM_API_KEY is not set.");
    return {
      provider: "deepgram",
      apiKey: deepgramKey,
      model: read(env, "DEEPGRAM_MODEL") ?? DEFAULTS.deepgramModel,
      language,
      mipOptOut: isTrue(read(env, "DEEPGRAM_MIP_OPT_OUT")),
    };
  };
  const groq = (): SttConfig => {
    if (!groqKey) throw new ConfigError("STT_PROVIDER is groq but GROQ_API_KEY is not set.");
    return {
      provider: "openai-compatible",
      label: "groq",
      baseUrl: GROQ_BASE_URL,
      apiKey: groqKey,
      model: customModel ?? DEFAULTS.groqSttModel,
      language,
    };
  };
  const custom = (): SttConfig => {
    if (!customUrl || !customKey || !customModel) {
      throw new ConfigError("An OpenAI-compatible speech-to-text provider needs STT_BASE_URL, STT_API_KEY and STT_MODEL.");
    }
    return {
      provider: "openai-compatible",
      label: hostLabel(customUrl),
      baseUrl: trimSlash(customUrl),
      apiKey: customKey,
      model: customModel,
      language,
    };
  };

  switch (choice) {
    case "deepgram":
      return deepgram();
    case "groq":
      return groq();
    case "openai-compatible":
    case "openai":
    case "custom":
      return custom();
    case "mock":
    case "demo":
      return { provider: "mock", model: null };
    case undefined:
      break;
    default:
      throw new ConfigError(`Unknown STT_PROVIDER "${choice}". Use deepgram, groq, openai-compatible or mock.`);
  }

  if (deepgramKey) return deepgram();
  if (customUrl && customKey && customModel) return custom();
  if (groqKey) return groq();
  return { provider: "mock", model: null };
}

const EFFORTS: AnthropicEffort[] = ["low", "medium", "high", "xhigh", "max"];

export function getCoachConfig(env: Env = process.env, stt: SttConfig = getSttConfig(env)): CoachConfig {
  const choice = read(env, "COACH_PROVIDER")?.toLowerCase();
  const anthropicKey = read(env, "ANTHROPIC_API_KEY");
  const groqKey = read(env, "GROQ_API_KEY");
  const customUrl = read(env, "COACH_BASE_URL");
  const customKey = read(env, "COACH_API_KEY");
  const customModel = read(env, "COACH_MODEL");
  const structuredSetting = read(env, "COACH_STRUCTURED")?.toLowerCase();

  // Claude is used when its key is set, or when COACH_PROVIDER asks for it by
  // name. Asking by name without a key is for running the app on your own
  // computer after `ant auth login`: the SDK finds that sign-in by itself.
  const anthropic = (): CoachConfig => {
    const effortSetting = read(env, "ANTHROPIC_EFFORT")?.toLowerCase() as AnthropicEffort | undefined;
    if (effortSetting && !EFFORTS.includes(effortSetting)) {
      throw new ConfigError(`ANTHROPIC_EFFORT must be one of ${EFFORTS.join(", ")}.`);
    }
    return {
      provider: "anthropic",
      apiKey: anthropicKey ?? null,
      model: read(env, "ANTHROPIC_MODEL") ?? DEFAULTS.anthropicModel,
      effort: effortSetting ?? DEFAULTS.anthropicEffort,
    };
  };
  const structured = (fallback: CoachStructuredMode): CoachStructuredMode => {
    if (structuredSetting === "json_schema" || structuredSetting === "json_object") return structuredSetting;
    if (structuredSetting) throw new ConfigError("COACH_STRUCTURED must be json_schema or json_object.");
    return fallback;
  };
  const groq = (): CoachConfig => {
    if (!groqKey) throw new ConfigError("COACH_PROVIDER is groq but GROQ_API_KEY is not set.");
    return {
      provider: "openai-compatible",
      label: "groq",
      baseUrl: GROQ_BASE_URL,
      apiKey: groqKey,
      model: customModel ?? DEFAULTS.groqCoachModel,
      // Groq enforces a JSON schema on its default coach model.
      structured: structured(customModel ? "json_object" : "json_schema"),
    };
  };
  const custom = (): CoachConfig => {
    if (!customUrl || !customKey || !customModel) {
      throw new ConfigError("An OpenAI-compatible coach needs COACH_BASE_URL, COACH_API_KEY and COACH_MODEL.");
    }
    return {
      provider: "openai-compatible",
      label: hostLabel(customUrl),
      baseUrl: trimSlash(customUrl),
      apiKey: customKey,
      model: customModel,
      structured: structured("json_object"),
    };
  };

  switch (choice) {
    case "anthropic":
    case "claude":
      return anthropic();
    case "groq":
      return groq();
    case "openai-compatible":
    case "openai":
    case "custom":
      return custom();
    case "rules":
    case "none":
      return { provider: "rules", model: null };
    case "mock":
    case "demo":
      return { provider: "mock", model: null };
    case undefined:
      break;
    default:
      throw new ConfigError(`Unknown COACH_PROVIDER "${choice}". Use anthropic, groq, openai-compatible, rules or mock.`);
  }

  if (anthropicKey) return anthropic();
  if (customUrl && customKey && customModel) return custom();
  if (groqKey) return groq();
  // No coach key. Sample transcripts get sample coaching; real ones get the built-in rules.
  return stt.provider === "mock" ? { provider: "mock", model: null } : { provider: "rules", model: null };
}

export function getPasscode(env: Env = process.env): string | null {
  return read(env, "APP_PASSCODE") ?? null;
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^api\./, "");
  } catch {
    return "custom";
  }
}

/** The provider name shown to the user. Never includes keys. */
export function describeStt(config: SttConfig): { provider: string; model: string | null } {
  if (config.provider === "openai-compatible") return { provider: config.label, model: config.model };
  return { provider: config.provider, model: config.model };
}

export function describeCoach(config: CoachConfig): { provider: string; model: string | null } {
  if (config.provider === "openai-compatible") return { provider: config.label, model: config.model };
  return { provider: config.provider, model: config.model };
}

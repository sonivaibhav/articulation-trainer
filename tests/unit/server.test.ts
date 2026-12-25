import { beforeEach, describe, expect, it } from "vitest";
import { analyzeDelivery } from "@/lib/analysis/delivery";
import { toCoaching } from "@/lib/coach/schema";
import { partsForRound } from "@/lib/frameworks";
import {
  ConfigError,
  DEFAULTS,
  describeCoach,
  describeStt,
  getCoachConfig,
  getPasscode,
  getSttConfig,
} from "@/lib/server/config";
import { hitRateLimit, passcodeMatches, resetRateLimits } from "@/lib/server/guard";
import { supportsServerFallback } from "@/lib/server/llm/anthropic";
import { coachWithMock } from "@/lib/server/llm/mock";
import { extractJson } from "@/lib/server/llm/openaiCompatible";
import { buildSampleWords, transcribeWithMock } from "@/lib/server/stt/mock";
import { alignWords, deepgramToTranscript, spreadEvenly, whisperToTranscript } from "@/lib/server/stt/normalize";
import { fileNameFor, isPromptEcho } from "@/lib/server/stt/openaiCompatible";
import type { EvaluateRequest } from "@/lib/types";

describe("provider configuration", () => {
  it("runs in demo mode with no keys", () => {
    const stt = getSttConfig({});
    expect(stt.provider).toBe("mock");
    expect(getCoachConfig({}, stt).provider).toBe("mock");
    expect(getPasscode({})).toBeNull();
  });

  it("prefers Deepgram and Claude when their keys are present", () => {
    const env = { DEEPGRAM_API_KEY: "dg", ANTHROPIC_API_KEY: "sk", GROQ_API_KEY: "gq" };
    const stt = getSttConfig(env);
    expect(stt).toEqual({ provider: "deepgram", apiKey: "dg", model: "nova-3", language: "en", mipOptOut: false });
    expect(getCoachConfig(env, stt)).toEqual({
      provider: "anthropic",
      apiKey: "sk",
      model: "claude-haiku-5-5",
      effort: "medium",
    });
  });

  it("uses one Groq key for both jobs", () => {
    const env = { GROQ_API_KEY: "gq" };
    const stt = getSttConfig(env);
    const coach = getCoachConfig(env, stt);
    expect(describeStt(stt)).toEqual({ provider: "groq", model: "whisper-large-v3-turbo" });
    expect(describeCoach(coach)).toEqual({ provider: "groq", model: "openai/gpt-oss-120b" });
    expect(coach.provider === "openai-compatible" && coach.structured).toBe("json_schema");
    expect(coach.provider === "openai-compatible" && coach.baseUrl).toBe("https://api.groq.com/openai/v1");
  });

  it("falls back to the built-in coach when only speech-to-text is configured", () => {
    const env = { DEEPGRAM_API_KEY: "dg" };
    expect(getCoachConfig(env, getSttConfig(env)).provider).toBe("rules");
  });

  it("honours explicit choices and overrides", () => {
    const env = {
      STT_PROVIDER: "openai-compatible",
      STT_BASE_URL: "https://api.example.com/v1/",
      STT_API_KEY: "k",
      STT_MODEL: "whisper-1",
      STT_LANGUAGE: "de",
      COACH_PROVIDER: "anthropic",
      ANTHROPIC_API_KEY: " sk ",
      ANTHROPIC_MODEL: "claude-opus-5-6",
      ANTHROPIC_EFFORT: "high",
      APP_PASSCODE: " open-sesame ",
    };
    expect(getSttConfig(env)).toEqual({
      provider: "openai-compatible",
      label: "example.com",
      baseUrl: "https://api.example.com/v1",
      apiKey: "k",
      model: "whisper-1",
      language: "de",
    });
    expect(getCoachConfig(env)).toEqual({ provider: "anthropic", apiKey: "sk", model: "claude-opus-5-6", effort: "high" });
    expect(getPasscode(env)).toBe("open-sesame");
    expect(getCoachConfig({ COACH_PROVIDER: "rules", ANTHROPIC_API_KEY: "sk" }).provider).toBe("rules");
    expect(getSttConfig({ STT_PROVIDER: "mock", DEEPGRAM_API_KEY: "dg" }).provider).toBe("mock");
  });

  it("uses Claude without a key only when it is asked for by name", () => {
    // By name: the SDK is left to find the sign-in on the machine.
    expect(getCoachConfig({ COACH_PROVIDER: "anthropic" })).toEqual({
      provider: "anthropic",
      apiKey: null,
      model: DEFAULTS.anthropicModel,
      effort: DEFAULTS.anthropicEffort,
    });
    // Not asked for: no key means no Claude.
    expect(getCoachConfig({ DEEPGRAM_API_KEY: "dg" }).provider).toBe("rules");
  });

  it("explains inconsistent settings without leaking values", () => {
    expect(() => getSttConfig({ STT_PROVIDER: "deepgram" })).toThrow(ConfigError);
    expect(() => getSttConfig({ STT_PROVIDER: "wat" })).toThrow(/Unknown STT_PROVIDER/);
    expect(() => getCoachConfig({ ANTHROPIC_API_KEY: "sk", ANTHROPIC_EFFORT: "extreme" })).toThrow(/ANTHROPIC_EFFORT/);
    expect(() => getCoachConfig({ COACH_PROVIDER: "openai-compatible", COACH_API_KEY: "secret" })).toThrow(
      /COACH_BASE_URL/,
    );
  });

  it("knows which Claude models have a server-side fallback", () => {
    expect(supportsServerFallback("claude-haiku-5-5")).toBe(false);
    expect(supportsServerFallback("claude-haiku-4-5")).toBe(false);
    expect(supportsServerFallback("claude-sonnet-5")).toBe(false);
    expect(supportsServerFallback("claude-sonnet-5-6")).toBe(true);
    expect(supportsServerFallback("claude-opus-5-6")).toBe(true);
    expect(supportsServerFallback("claude-opus-5")).toBe(true);
    expect(supportsServerFallback("claude-fable-5-2")).toBe(true);
    expect(supportsServerFallback("claude-opus-4-8")).toBe(false);
  });
});

describe("access guard", () => {
  beforeEach(() => resetRateLimits());

  it("compares passcodes exactly", () => {
    expect(passcodeMatches("open-sesame", "open-sesame")).toBe(true);
    expect(passcodeMatches("open-sesam", "open-sesame")).toBe(false);
    expect(passcodeMatches("", "open-sesame")).toBe(false);
    expect(passcodeMatches(null, "open-sesame")).toBe(false);
  });

  it("limits requests per address inside a sliding window", () => {
    const rule = { name: "t", limit: 3, windowMs: 1000 };
    expect(hitRateLimit("1.1.1.1", rule, 0)).toBeNull();
    expect(hitRateLimit("1.1.1.1", rule, 100)).toBeNull();
    expect(hitRateLimit("1.1.1.1", rule, 200)).toBeNull();
    expect(hitRateLimit("1.1.1.1", rule, 300)).toBe(1);
    expect(hitRateLimit("2.2.2.2", rule, 300)).toBeNull();
    expect(hitRateLimit("1.1.1.1", rule, 1001)).toBeNull();
  });
});

describe("Deepgram responses", () => {
  const payload = {
    metadata: { duration: 6.4, request_id: "x" },
    results: {
      channels: [
        {
          alternatives: [
            {
              transcript: "Um, we need two more weeks.",
              confidence: 0.98,
              words: [
                { word: "um", start: 0.4, end: 0.7, confidence: 0.9, punctuated_word: "Um," },
                { word: "we", start: 0.9, end: 1.0, confidence: 0.99, punctuated_word: "we" },
                { word: "need", start: 1.0, end: 1.2, confidence: 0.99, punctuated_word: "need" },
                { word: "two", start: 1.2, end: 1.4, confidence: 0.99, punctuated_word: "two" },
                { word: "more", start: 1.4, end: 1.6, confidence: 0.99 },
                { word: "weeks", start: 1.6, end: 2.0, confidence: 0.99, punctuated_word: "weeks." },
                { word: 42, start: "bad" },
              ],
            },
          ],
        },
      ],
    },
  };

  it("keeps punctuation, fillers and timings", () => {
    const t = deepgramToTranscript(payload, "nova-3", 7);
    expect(t.text).toBe("Um, we need two more weeks.");
    expect(t.words).toHaveLength(6);
    expect(t.words[0]).toEqual({ text: "Um,", start: 0.4, end: 0.7, confidence: 0.9 });
    expect(t.durationSec).toBe(6.4);
    expect(t.hasTimings).toBe(true);
    expect(t.provider).toBe("deepgram");
    expect(analyzeDelivery(t).delivery.fillerBreakdown).toEqual({ um: 1 });
  });

  it("survives empty and malformed payloads", () => {
    for (const bad of [null, {}, { results: { channels: [] } }, "nope", { results: { channels: [{ alternatives: [{}] }] } }]) {
      const t = deepgramToTranscript(bad, "nova-3", 9);
      expect(t.words).toEqual([]);
      expect(t.text).toBe("");
      expect(t.durationSec).toBe(9);
      expect(t.hasTimings).toBe(false);
    }
  });
});

describe("Whisper-style responses", () => {
  it("attaches word timings to the punctuated text", () => {
    const t = whisperToTranscript(
      {
        text: " So, um, we need two more weeks. That's the ask.",
        duration: 5.2,
        words: [
          { word: "So", start: 0.2, end: 0.4 },
          { word: "um", start: 0.5, end: 0.8 },
          { word: "we", start: 1.0, end: 1.1 },
          { word: "need", start: 1.1, end: 1.3 },
          { word: "two", start: 1.3, end: 1.5 },
          { word: "more", start: 1.5, end: 1.7 },
          { word: "weeks", start: 1.7, end: 2.1 },
          { word: "That's", start: 2.8, end: 3.1 },
          { word: "the", start: 3.1, end: 3.2 },
          { word: "ask", start: 3.2, end: 3.6 },
        ],
      },
      "groq",
      "whisper-large-v3-turbo",
      6,
    );
    expect(t.hasTimings).toBe(true);
    expect(t.words.map((w) => w.text)).toEqual(["So,", "um,", "we", "need", "two", "more", "weeks.", "That's", "the", "ask."]);
    expect(t.words[6]).toEqual({ text: "weeks.", start: 1.7, end: 2.1 });
    expect(t.durationSec).toBe(5.2);
    expect(t.provider).toBe("groq");
  });

  it("fills in timings for tokens the word list does not contain", () => {
    const aligned = alignWords(
      ["We", "ship", "on", "the", "9th", "of", "May."],
      [
        { word: "We", start: 0, end: 0.2 },
        { word: "ship", start: 0.2, end: 0.5 },
        { word: "on", start: 0.5, end: 0.6 },
        { word: "the", start: 0.6, end: 0.7 },
        { word: "ninth", start: 0.7, end: 1.1 },
        { word: "of", start: 1.1, end: 1.2 },
        { word: "May", start: 1.2, end: 1.5 },
      ],
    );
    expect(aligned).not.toBeNull();
    expect(aligned![4].text).toBe("9th");
    expect(aligned![4].start).toBeGreaterThanOrEqual(0.7);
    expect(aligned![4].end).toBeLessThanOrEqual(1.1);
    expect(aligned![6]).toEqual({ text: "May.", start: 1.2, end: 1.5 });
  });

  it("refuses to align unrelated word lists", () => {
    expect(alignWords(["alpha", "beta", "gamma"], [{ word: "one", start: 0, end: 1 }])).toBeNull();
  });

  it("falls back to segment timings, then to an even spread", () => {
    const bySegment = whisperToTranscript(
      {
        text: "We ship Friday. Partners know.",
        segments: [
          { start: 0, end: 1.5, text: " We ship Friday." },
          { start: 2, end: 3, text: " Partners know." },
        ],
      },
      "x",
      "m",
      4,
    );
    expect(bySegment.hasTimings).toBe(true);
    expect(bySegment.words[3].start).toBe(2);
    expect(bySegment.durationSec).toBe(3);

    const textOnly = whisperToTranscript({ text: "We ship Friday." }, "x", "m", 3);
    expect(textOnly.hasTimings).toBe(false);
    expect(textOnly.words).toHaveLength(3);
    expect(textOnly.words[2].end).toBeLessThanOrEqual(3);

    expect(whisperToTranscript({}, "x", "m", 3).words).toEqual([]);
    expect(spreadEvenly([], 0, 1)).toEqual([]);
  });

  it("names the upload after its format and spots an echoed prompt", () => {
    expect(fileNameFor("audio/webm;codecs=opus")).toBe("take.webm");
    expect(fileNameFor("audio/mp4")).toBe("take.m4a");
    expect(fileNameFor("audio/ogg; codecs=opus")).toBe("take.ogg");
    expect(fileNameFor("application/octet-stream")).toBe("take.webm");
    expect(isPromptEcho("Umm, let me think, like, hmm...")).toBe(true);
    expect(isPromptEcho("Okay, so, uh, here's what I'm, you know, thinking.")).toBe(true);
    expect(isPromptEcho("We need two more weeks.")).toBe(false);
    expect(isPromptEcho("")).toBe(false);
  });
});

describe("demo mode", () => {
  it("returns a sample that fits inside the recording and ends on a sentence", async () => {
    const t = await transcribeWithMock({ audio: new ArrayBuffer(8), mimeType: "audio/webm", durationSec: 30, roundKind: "first" });
    expect(t.demo).toBe(true);
    expect(t.words.length).toBeGreaterThan(30);
    expect(t.words[t.words.length - 1].end).toBeLessThan(30);
    expect(/[.?!]$/.test(t.words[t.words.length - 1].text)).toBe(true);
    const { delivery } = analyzeDelivery(t);
    expect(delivery.wpm).toBeGreaterThan(110);
    expect(delivery.wpm).toBeLessThan(190);
    expect(delivery.fillerCount).toBeGreaterThan(2);
  });

  it("returns nothing for a recording that is too short", async () => {
    const t = await transcribeWithMock({ audio: new ArrayBuffer(8), mimeType: "audio/webm", durationSec: 2, roundKind: "first" });
    expect(t.words).toEqual([]);
    expect(buildSampleWords("One two three.", 0.5)).toEqual([]);
  });

  it("gives sample coaching that improves from the first take to the second", async () => {
    const request = (kind: "first" | "sharpen" | "curveball", sentences: string[]): EvaluateRequest => ({
      scenario: { title: "t", situation: "s", task: "k", category: "updates" },
      frameworkId: "bluf",
      round: { kind, number: 1, of: 3, prompt: "p", limitSec: 120, targetSec: 120 },
      sentences,
      delivery: { wpm: 150, fillersPerMin: 3, fillerCount: 5, hedgeCount: 2, topFillers: [], topHedges: [], speakingSec: 60, wordCount: 150 },
    });
    const first = toCoaching(await coachWithMock(request("first", ["So, um, hi.", "We need a bit more time."])), {
      parts: partsForRound("bluf", "first"),
      sentenceCount: 2,
      provider: "demo",
      demo: true,
    });
    const second = toCoaching(await coachWithMock(request("sharpen", ["The bottom line is two weeks."])), {
      parts: partsForRound("bluf", "sharpen"),
      sentenceCount: 1,
      provider: "demo",
      demo: true,
    });
    expect(first.demo).toBe(true);
    expect(first.bottomLineFirst).toBe(false);
    expect(first.bottomLineSentence).toBe(1);
    expect(first.frameworkParts.map((p) => p.covered)).toEqual([false, true, true]);
    expect(second.bottomLineFirst).toBe(true);
    expect(second.scores!.structure).toBeGreaterThan(first.scores!.structure);
    expect(second.rewrite).toMatch(/two weeks/);
  });
});

describe("extractJson", () => {
  it("reads plain, fenced and wrapped JSON", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Here you go: {"a":{"b":2}} Hope it helps')).toEqual({ a: { b: 2 } });
    expect(extractJson("no json here")).toBeNull();
    expect(extractJson("{broken")).toBeNull();
  });
});

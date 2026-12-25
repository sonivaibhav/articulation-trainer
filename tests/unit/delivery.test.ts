import { describe, expect, it } from "vitest";
import { analyzeDelivery, paceBand } from "@/lib/analysis/delivery";
import { endsSentence, splitSentences } from "@/lib/analysis/text";
import { transcriptFrom, wordsFrom } from "./helpers";

const SPEECH =
  "The bottom line is we need to move the launch by two weeks. " +
  "Testing found three payment bugs that block checkout. " +
  "Engineering can fix them by the ninth, and QA needs four more days. " +
  "I need your approval today so we can tell the partners tomorrow.";

describe("analyzeDelivery", () => {
  it("measures pace from word timings", () => {
    const { delivery } = analyzeDelivery(transcriptFrom(SPEECH, 150));
    expect(delivery.wordCount).toBe(46);
    expect(delivery.wpm).toBeGreaterThanOrEqual(148);
    expect(delivery.wpm).toBeLessThanOrEqual(156);
    expect(delivery.paceBand).toBe("on-pace");
    expect(delivery.sentenceCount).toBe(4);
    expect(delivery.fillerCount).toBe(0);
    expect(delivery.tooShort).toBe(false);
  });

  it("does not count hesitation sounds as words", () => {
    const clean = analyzeDelivery(transcriptFrom(SPEECH, 150)).delivery;
    const withUms = analyzeDelivery(transcriptFrom(SPEECH.replace(/we /g, "um, we "), 150)).delivery;
    expect(withUms.wordCount).toBe(clean.wordCount);
    expect(withUms.fillerCount).toBe(2);
    expect(withUms.fillerBreakdown).toEqual({ um: 2 });
    expect(withUms.fillersPerMin).toBeGreaterThan(5);
  });

  it("reports long pauses and the silence before the first word", () => {
    const words = wordsFrom("We need two more weeks. <3> The reason is three open payment bugs in checkout today.", 150, 1.5);
    const { delivery } = analyzeDelivery({
      text: "",
      words,
      durationSec: 12,
      provider: "test",
      hasTimings: true,
    });
    expect(delivery.longPauses).toBe(1);
    expect(delivery.longestPauseSec).toBeGreaterThan(3);
    expect(delivery.leadInSec).toBe(1.5);
  });

  it("declines to measure a take that is too short", () => {
    const { delivery } = analyzeDelivery(transcriptFrom("Hello there. Testing."));
    expect(delivery.tooShort).toBe(true);
    expect(delivery.wpm).toBeNull();
    expect(delivery.fillersPerMin).toBeNull();
    expect(delivery.paceBand).toBeNull();
  });

  it("falls back to the recording length when there are no timings", () => {
    const words = wordsFrom(SPEECH).map((w) => ({ ...w, start: 0, end: 0 }));
    const { delivery } = analyzeDelivery(
      { text: SPEECH, words, durationSec: 0, provider: "test", hasTimings: false },
      20,
    );
    expect(delivery.durationSec).toBe(20);
    expect(delivery.speakingSec).toBe(20);
    expect(delivery.wpm).toBe(138);
  });

  it("handles an empty transcript", () => {
    const { delivery, markers, sentences } = analyzeDelivery(
      { text: "", words: [], durationSec: 5, provider: "test", hasTimings: true },
      5,
    );
    expect(delivery.wordCount).toBe(0);
    expect(delivery.tooShort).toBe(true);
    expect(markers).toEqual([]);
    expect(sentences).toEqual([]);
  });
});

describe("paceBand", () => {
  it("maps words per minute to bands", () => {
    expect(paceBand(100)).toBe("too-slow");
    expect(paceBand(125)).toBe("slow");
    expect(paceBand(150)).toBe("on-pace");
    expect(paceBand(180)).toBe("fast");
    expect(paceBand(200)).toBe("too-fast");
  });
});

describe("sentences", () => {
  it("does not end a sentence on an abbreviation or an initial", () => {
    expect(endsSentence("Dr.")).toBe(false);
    expect(endsSentence("e.g.")).toBe(false);
    expect(endsSentence("J.")).toBe(false);
    expect(endsSentence("done.")).toBe(true);
    expect(endsSentence("No.")).toBe(true);
    expect(endsSentence("ready?")).toBe(true);
  });

  it("splits on punctuation", () => {
    const sentences = splitSentences(wordsFrom("We ship Friday. Is that okay? Good!"));
    expect(sentences.map((s) => s.text)).toEqual(["We ship Friday.", "Is that okay?", "Good!"]);
    expect(sentences[1].startWord).toBe(3);
    expect(sentences[1].endWord).toBe(5);
  });

  it("falls back to pauses when there is no punctuation", () => {
    const sentences = splitSentences(wordsFrom("we ship on friday as planned <1.2> the partners know about it already"));
    expect(sentences).toHaveLength(2);
    expect(sentences[0].text).toBe("we ship on friday as planned");
  });
});

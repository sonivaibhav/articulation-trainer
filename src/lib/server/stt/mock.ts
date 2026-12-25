import { isHesitation } from "../../analysis/markers";
import { endsSentence, hasBreakAfter, normalizeToken } from "../../analysis/text";
import type { RoundKind, Transcript, Word } from "../../types";
import type { SttInput } from "./index";

/**
 * Demo mode. Returns a sample transcript instead of the user's speech, so the
 * whole app can be tried before any key is set up. The sample follows the
 * session's arc: a rambling first take, a tighter second one, a short answer.
 * Every result is flagged `demo` and the screens say so.
 */
const SAMPLES: Record<RoundKind, string> = {
  first:
    "So, um, I wanted to give you a quick update on where we are. As you know, the team has been working really hard " +
    "over the last few weeks and, uh, we hit a couple of issues along the way. I think the main one is that testing took, " +
    "like, longer than we expected. You know, we found some problems late and, um, that kind of pushed things back. " +
    "So basically what I'm saying is we are probably going to need a bit more time. I guess about two weeks. " +
    "Um, the good news is the core work is done and, uh, the fixes are already in progress. I just wanted to flag it early " +
    "so, you know, nobody is surprised. If we get the two weeks, I think we can ship with confidence. " +
    "So, yeah, the ask is, um, can we move the date by two weeks? I know that is not ideal, and, uh, I am sorry about the " +
    "timing. We looked at cutting scope instead, but, like, the pieces that are left all depend on each other, so that " +
    "does not really buy us anything. Anyway, that is kind of where we are, and I am happy to go into more detail.",
  sharpen:
    "The bottom line is we need to move the launch by two weeks. Testing found three issues late, and fixing them properly " +
    "takes until the ninth. The core work is done and the fixes are in progress. If we ship on the original date, we ship " +
    "with known problems in the main flow. With two more weeks we ship clean, and, um, I am confident in that date. " +
    "We looked at cutting scope instead, but the remaining pieces depend on each other, so it would not save time. " +
    "I need your approval today so we can tell the partners tomorrow. I think that is the right call.",
  curveball:
    "The biggest risk is that the fixes uncover something else. Um, to manage that, we finish the highest-risk fix first, " +
    "by Wednesday, so we know early. If it slips again, I will tell you that day, not at the deadline.",
};

const BASE_WORD_SEC = 0.36;
const START_SEC = 0.7;

/** Lays the sample out in time at a natural pace, with pauses at punctuation. */
export function buildSampleWords(text: string, maxSec: number): Word[] {
  const words: Word[] = [];
  let t = START_SEC;
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const norm = normalizeToken(token);
    const length = isHesitation(norm) ? 0.45 : Math.min(0.6, BASE_WORD_SEC * (0.6 + norm.length / 10));
    const end = t + length;
    if (end > maxSec - 0.3) break;
    words.push({ text: token, start: Math.round(t * 1000) / 1000, end: Math.round(end * 1000) / 1000, confidence: 0.99 });
    t = end + 0.05;
    if (endsSentence(token)) t += 0.5;
    else if (hasBreakAfter(token)) t += 0.18;
    if (isHesitation(norm)) t += 0.15;
  }
  // Do not stop in the middle of a sentence if a complete one is available.
  let lastStop = -1;
  for (let i = words.length - 1; i >= 0; i--) {
    if (endsSentence(words[i].text)) {
      lastStop = i;
      break;
    }
  }
  return lastStop >= 0 ? words.slice(0, lastStop + 1) : words;
}

export async function transcribeWithMock(input: SttInput): Promise<Transcript> {
  const words = input.durationSec < 3 ? [] : buildSampleWords(SAMPLES[input.roundKind], input.durationSec);
  return {
    text: words.map((w) => w.text).join(" "),
    words,
    durationSec: input.durationSec,
    provider: "demo",
    hasTimings: words.length > 0,
    demo: true,
  };
}

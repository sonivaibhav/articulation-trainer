import { describe, expect, it } from "vitest";
import { findMarkers, isHesitation, tally, toSegments, topLabels } from "@/lib/analysis/markers";
import { labels, wordsFrom } from "./helpers";

const find = (text: string) => findMarkers(wordsFrom(text));

describe("hesitations", () => {
  it("recognises the common hesitation sounds", () => {
    for (const sound of ["um", "umm", "uh", "uhh", "uhm", "er", "erm", "ah", "hmm", "mm", "mhm"]) {
      expect(isHesitation(sound), sound).toBe(true);
    }
  });

  it("leaves real words alone", () => {
    for (const word of ["a", "i", "am", "her", "error", "hum", "the", "um-brella", "more", "me", "him", "mom"]) {
      expect(isHesitation(word), word).toBe(false);
    }
  });

  it("finds them with punctuation attached", () => {
    const markers = find("So the, um, launch is, uh, late. Uhm, yes.");
    expect(markers.filter((m) => m.type === "hesitation").map((m) => m.label)).toEqual(["um", "uh", "um"]);
  });
});

describe("crutch words", () => {
  it("counts filler uses of 'like'", () => {
    expect(labels(find("It was, like, three weeks late."))).toContain("like");
    expect(labels(find("Like, we tried everything."))).toContain("like");
    expect(labels(find("It was like really hard to ship."))).toContain("like");
  });

  it("does not count honest uses of 'like'", () => {
    expect(labels(find("I would like to move the date."))).not.toContain("like");
    expect(labels(find("It looks like a pricing problem."))).not.toContain("like");
    expect(labels(find("Customers like the new flow."))).not.toContain("like");
    expect(labels(find("We need something like a weekly review."))).not.toContain("like");
  });

  it("counts 'you know' as a filler but not as a clause", () => {
    expect(labels(find("The team is, you know, stretched."))).toContain("you know");
    expect(labels(find("We shipped it, you know."))).toContain("you know");
    expect(labels(find("You know what the risk is."))).not.toContain("you know");
    expect(labels(find("Do you know the deadline?"))).not.toContain("you know");
  });

  it("counts 'so' only as a throat-clearing opener", () => {
    expect(labels(find("So, the bottom line is we slip a week."))).toContain("so (opener)");
    expect(labels(find("We slipped, so the launch moves."))).not.toContain("so (opener)");
  });

  it("counts a tag question but not a real one", () => {
    expect(labels(find("We ship Friday, right?"))).toContain("right?");
    expect(labels(find("Is that right?"))).not.toContain("right?");
  });

  it("finds multi-word crutches before their parts", () => {
    const markers = find("At the end of the day, you know what I mean, it works.");
    expect(labels(markers)).toEqual(["at the end of the day", "you know what i mean"]);
  });
});

describe("hedges", () => {
  it("finds softeners", () => {
    const markers = find("I think we should maybe wait. It is kind of risky and I guess we could probably slip.");
    expect(markers.every((m) => m.type === "hedge")).toBe(true);
    expect(labels(markers)).toEqual(["i think", "maybe", "kind of", "i guess", "probably"]);
  });

  it("does not flag 'this kind of' and 'what kind of'", () => {
    expect(labels(find("This kind of problem is common."))).not.toContain("kind of");
    expect(labels(find("What sort of budget do we have?"))).not.toContain("sort of");
  });

  it("flags an apology at the start of a sentence only", () => {
    expect(labels(find("Sorry, one more thing."))).toContain("sorry");
    expect(labels(find("I am sorry about the delay."))).not.toContain("sorry");
  });
});

describe("tally and segments", () => {
  it("counts per label and sorts by frequency", () => {
    const markers = find("Um, so, um, I think, uh, we should, um, wait.");
    const fillers = tally(markers, ["hesitation", "crutch"]);
    expect(fillers.um).toBe(3);
    expect(fillers.uh).toBe(1);
    expect(topLabels(fillers, 1)).toEqual(["um"]);
    expect(tally(markers, ["hedge"])).toEqual({ "i think": 1 });
  });

  it("splits a transcript into plain and highlighted segments that rebuild the text", () => {
    const words = wordsFrom("Um, I think we should, you know, ship it on Friday.");
    const segments = toSegments(words, findMarkers(words));
    expect(segments.map((s) => s.text).join(" ")).toBe(words.map((w) => w.text).join(" "));
    expect(segments.filter((s) => s.type).map((s) => s.type)).toEqual(["hesitation", "hedge", "crutch"]);
    expect(segments[0].startWord).toBe(0);
  });

  it("handles an empty transcript", () => {
    expect(findMarkers([])).toEqual([]);
    expect(toSegments([], [])).toEqual([]);
  });
});

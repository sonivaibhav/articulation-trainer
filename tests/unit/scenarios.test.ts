import { describe, expect, it } from "vitest";
import { FRAMEWORKS, partsForRound } from "@/lib/frameworks";
import {
  BREATHER_SEC,
  CATEGORY_ORDER,
  SCENARIOS,
  buildPlan,
  getScenario,
  makeCustomScenario,
  pickScenario,
  sessionLengthSec,
} from "@/lib/scenarios";

describe("scenario library", () => {
  it("has unique ids and complete entries", () => {
    const ids = new Set(SCENARIOS.map((s) => s.id));
    expect(ids.size).toBe(SCENARIOS.length);
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(60);
    for (const s of SCENARIOS) {
      expect(FRAMEWORKS[s.framework], s.id).toBeDefined();
      expect(CATEGORY_ORDER, s.id).toContain(s.category);
      expect(s.title.length, s.id).toBeGreaterThan(3);
      expect(s.situation.length, s.id).toBeGreaterThan(20);
      expect(s.task.length, s.id).toBeGreaterThan(5);
      expect(s.curveball.length, s.id).toBeGreaterThan(8);
      expect(getScenario(s.id)).toBe(s);
    }
  });

  it("covers every category and every framework", () => {
    for (const category of CATEGORY_ORDER) {
      expect(SCENARIOS.filter((s) => s.category === category).length, category).toBeGreaterThanOrEqual(4);
    }
    for (const id of Object.keys(FRAMEWORKS)) {
      expect(SCENARIOS.some((s) => s.framework === id), id).toBe(true);
    }
  });
});

describe("pickScenario", () => {
  it("is stable for a day and changes with the salt", () => {
    const a = pickScenario({ dateKey: "2026-12-25" });
    const b = pickScenario({ dateKey: "2026-12-25" });
    expect(a.id).toBe(b.id);
    const shuffled = new Set(
      Array.from({ length: 12 }, (_, salt) => pickScenario({ dateKey: "2026-12-25", salt }).id),
    );
    expect(shuffled.size).toBeGreaterThan(4);
  });

  it("varies from day to day", () => {
    const picks = new Set(
      Array.from({ length: 30 }, (_, i) => pickScenario({ dateKey: `2026-11-${String(i + 1).padStart(2, "0")}` }).id),
    );
    expect(picks.size).toBeGreaterThan(15);
  });

  it("skips recently used scenarios", () => {
    const recentIds = SCENARIOS.slice(0, 40).map((s) => s.id);
    for (let salt = 0; salt < 50; salt++) {
      const pick = pickScenario({ dateKey: "2026-12-25", recentIds, salt });
      expect(recentIds).not.toContain(pick.id);
    }
  });

  it("stays inside the chosen categories and still picks when everything is recent", () => {
    const pushback = SCENARIOS.filter((s) => s.category === "pushback");
    const pick = pickScenario({
      dateKey: "2026-12-25",
      categories: ["pushback"],
      recentIds: pushback.map((s) => s.id),
    });
    expect(pick.category).toBe("pushback");
  });
});

describe("session plan", () => {
  it("fits three rounds and two resets into exactly six minutes by default", () => {
    const plan = buildPlan(SCENARIOS[0], 120);
    expect(plan.map((r) => r.kind)).toEqual(["first", "sharpen", "curveball"]);
    const speaking = plan.reduce((sum, r) => sum + r.durationSec, 0) + 2 * BREATHER_SEC;
    expect(speaking).toBe(360);
    expect(sessionLengthSec(60, 120)).toBe(600);
    expect(plan[1].targetSec).toBe(90);
    expect(plan[2].targetSec).toBe(60);
    expect(plan[2].prompt).toBe(SCENARIOS[0].curveball);
  });

  it("keeps targets within the limits for shorter rounds", () => {
    for (const roundSec of [60, 90, 120]) {
      for (const round of buildPlan(SCENARIOS[1], roundSec)) {
        expect(round.targetSec).toBeLessThanOrEqual(round.durationSec);
        expect(round.durationSec).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it("uses a compact structure for the curveball round", () => {
    expect(partsForRound("star", "curveball").map((p) => p.key)).toEqual(["answer", "because", "close"]);
    expect(partsForRound("star", "first")).toBe(FRAMEWORKS.star.parts);
  });
});

describe("custom scenarios", () => {
  it("builds a scenario from the user's own topic", () => {
    const s = makeCustomScenario("  Tell my manager   I want to lead the migration ", "prep", "2026-12-25");
    expect(s.custom).toBe(true);
    expect(s.task).toBe("Tell my manager I want to lead the migration");
    expect(s.framework).toBe("prep");
    expect(s.curveball.length).toBeGreaterThan(5);
    expect(s.id).toBe(makeCustomScenario("Tell my manager I want to lead the migration", "bluf", "2027-01-01").id);
  });
});

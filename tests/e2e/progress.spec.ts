import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { addDays } from "../../src/lib/dates";
import { formatMetric, summarizeMetric, toPoints } from "../../src/lib/progress";
import { buildBackup, type Backup } from "./history";
import { TODAY, expect, snapshot, startClock, tab, test } from "./support";

/** Twelve sessions, one a day, the newest from yesterday. */
const backup = buildBackup(addDays(TODAY, -1), 12);
const points = toPoints(backup.sessions);
const newest = points[points.length - 1];
const secondNewest = points[points.length - 2];
const oldest = points[0];

async function importBackup(page: Page, file: Backup | Record<string, unknown>): Promise<void> {
  await page.getByLabel("Backup file to import").setInputFiles({
    name: "upfront-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
}

test.describe("history and progress", () => {
  test.beforeEach(async ({ page }) => {
    await startClock(page);
    await page.goto("/settings");
    await importBackup(page, backup);
    await expect(page.getByText("Added 12 sessions from the backup.")).toBeVisible();
  });

  test("an imported history shows up on the home screen", async ({ page }) => {
    await tab(page, "Today").click();
    // Twelve days in a row up to yesterday: the streak is alive but needs today.
    await expect(page.getByText("12-day streak. Practise today to keep it alive.")).toBeVisible();
    await expect(page.getByText("Your focus from last time")).toBeVisible();

    const stats = page.getByRole("region", { name: "Your last 7 sessions" });
    const score = summarizeMetric(points, "score");
    await expect(stats.getByText("Average score")).toBeVisible();
    await expect(stats.getByText(`${Math.round(score.current!)}out of 100`)).toBeVisible();
    // Twelve sessions: the latest seven are compared with the five before them.
    await expect(stats.getByText(/vs the 5 before, better/)).toBeVisible();
    await snapshot(page, "20-home-with-history", true);
  });

  test("the trend can be read as a chart, by keyboard and as a table", async ({ page }) => {
    await tab(page, "Progress").click();
    await expect(page.getByRole("heading", { name: "Score by session" })).toBeVisible();

    await test.step("score", async () => {
      const summary = summarizeMetric(points, "score");
      const chart = page.getByRole("group", { name: /^Score for your last 12 sessions/ });
      const summaryLine = chart.getByText(`Average of your latest 7: ${formatMetric("score", summary.current!)}.`);
      await expect(summaryLine).toBeVisible();
      await expect(chart.locator("svg path")).toHaveCount(2);
      const readout = chart.locator("[aria-live]");
      await expect(readout).toHaveText(`Latest session: ${newest.score} out of 100.`);
      await snapshot(page, "21-progress-score", true);

      // Arrow keys walk through the sessions, newest first.
      await chart.focus();
      await expect(readout).toHaveText(`Tue, Mar 17, ${newest.title}: ${newest.score} out of 100.`);
      await page.keyboard.press("ArrowLeft");
      await expect(readout).toHaveText(`Mon, Mar 16, ${secondNewest.title}: ${secondNewest.score} out of 100.`);
      await page.keyboard.press("Home");
      await expect(readout).toHaveText(`Fri, Mar 6, ${oldest.title}: ${oldest.score} out of 100.`);
      // The same reading is on screen, above the plot, in place of the summary.
      await expect(chart.getByText(`Fri, Mar 6 · ${oldest.title}`)).toBeVisible();
      await expect(summaryLine).toBeHidden();
      await snapshot(page, "22-progress-score-reading");
      await page.keyboard.press("Escape");
      await expect(summaryLine).toBeVisible();
    });

    await test.step("score, by touch", async () => {
      const chart = page.getByRole("group", { name: /^Score for your last 12 sessions/ });
      const readout = chart.locator("[aria-live]");
      const box = (await chart.boundingBox())!;
      // A finger on the plot, a little right of the middle: the eighth of twelve sessions.
      const eighth = points[7];
      await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height - 90);
      await expect(readout).toHaveText(`Fri, Mar 13, ${eighth.title}: ${eighth.score} out of 100.`);
      // The finger is gone, the reading stays until the next touch somewhere else.
      await expect(chart.getByText(`Fri, Mar 13 · ${eighth.title}`)).toBeVisible();
      await page.getByRole("heading", { name: "Progress" }).tap();
      await expect(readout).toHaveText(`Latest session: ${newest.score} out of 100.`);
    });

    await test.step("pace, against its target range", async () => {
      await page.getByRole("group", { name: "Measure" }).getByText("Pace").click();
      await expect(page.getByRole("heading", { name: "Pace by session" })).toBeVisible();
      const chart = page.getByRole("group", { name: /^Pace for your last 12 sessions/ });
      await expect(chart.getByText("Target max 160")).toBeVisible();
      await expect(chart.getByText("Target min 140")).toBeVisible();
      await snapshot(page, "23-progress-pace", true);
    });

    await test.step("filler words, against the clean limit", async () => {
      await page.getByRole("group", { name: "Measure" }).getByText("Fillers").click();
      await expect(page.getByRole("heading", { name: "Fillers by session" })).toBeVisible();
      const chart = page.getByRole("group", { name: /^Fillers for your last 12 sessions/ });
      await expect(chart.getByText("Clean limit 2")).toBeVisible();
      await snapshot(page, "24-progress-fillers", true);
    });

    await test.step("the same numbers as a table", async () => {
      await page.getByRole("button", { name: "Table" }).click();
      const rows = page.getByRole("table").getByRole("row");
      await expect(rows).toHaveCount(13);
      const first = rows.nth(1);
      await expect(first.getByRole("rowheader")).toContainText("Yesterday");
      await expect(first.getByRole("rowheader")).toContainText(newest.title);
      await expect(first.getByRole("cell")).toHaveText([
        formatMetric("score", newest.score!),
        formatMetric("wpm", newest.wpm!),
        formatMetric("fillers", newest.fillers!),
      ]);
      await snapshot(page, "25-progress-table", true);
      await expect(page.getByRole("button", { name: "Chart" })).toHaveAttribute("aria-pressed", "true");
    });
  });

  test("a past session opens with its transcript and coaching, and can be deleted", async ({ page }) => {
    await tab(page, "Progress").click();
    const list = page.getByRole("region", { name: "Sessions" });
    await expect(list.getByRole("listitem")).toHaveCount(12);
    await list.getByRole("link", { name: new RegExp(newest.title) }).click();

    await expect(page.getByRole("heading", { name: newest.title })).toBeVisible();
    await expect(page.getByText("AI coach", { exact: true })).toBeVisible();
    await expect(page.getByText("What you said")).toBeVisible();
    // A backup carries no audio, and the review says so instead of showing a dead player.
    await expect(page.getByText("The recording of this take is no longer on this device.")).toBeVisible();
    await snapshot(page, "26-past-session", true);

    await page.getByRole("button", { name: "Delete this session" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(list.getByRole("listitem")).toHaveCount(11);
  });

  test("an export can be imported again after the device was wiped", async ({ page }) => {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export" }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(`upfront-backup-${TODAY}.json`);
    await expect(page.getByText("Backup created with 12 sessions. Recordings are not included.")).toBeVisible();

    const exported = JSON.parse(await readFile(await download.path(), "utf8")) as Backup;
    expect(exported.sessions).toHaveLength(12);
    expect(exported.takes).toHaveLength(36);
    expect(exported.takes.every((take) => take.hasAudio === false)).toBe(true);
    // The access code belongs to the device, not to the history.
    expect(exported.settings).not.toHaveProperty("passcode");

    await importBackup(page, exported);
    await expect(page.getByText("Everything in this backup is already on this device.")).toBeVisible();

    await page.getByRole("button", { name: "Delete everything on this device" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByText("Everything was deleted from this device.")).toBeVisible();

    await importBackup(page, exported);
    await expect(page.getByText("Added 12 sessions from the backup.")).toBeVisible();
  });

  test("a file from somewhere else is refused", async ({ page }) => {
    await importBackup(page, { app: "something-else", sessions: [], takes: [] });
    await expect(page.getByText("This file is not a backup from this app.")).toBeVisible();
  });
});

import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

/** A fixed Wednesday morning, so dates, greetings and streaks do not depend on when the tests run. */
export const TODAY = "2026-03-18";
const MORNING = new Date(`${TODAY}T09:30:00-04:00`);

interface Fixtures {
  /** Errors the page logged. A test fails if any are left when it ends. */
  problems: string[];
}

export const test = base.extend<Fixtures>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`uncaught: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await use(problems);
      expect(problems, "errors logged by the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Puts the page's clock under the test's control. Time keeps running at its
 * normal speed, and `page.clock.fastForward` jumps ahead.
 */
export async function startClock(page: Page): Promise<void> {
  await page.clock.install({ time: MORNING });
}

/** Seconds as the milliseconds that `page.clock.fastForward` takes. */
export function seconds(count: number): number {
  return count * 1000;
}

/** The countdown that is only on screen while a take is being recorded. */
export function takeClock(page: Page): Locator {
  return page.getByRole("timer", { name: "Time left in this take" });
}

/** One of the three tabs at the bottom of the screen. */
export function tab(page: Page, name: "Today" | "Progress" | "Settings"): Locator {
  return page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });
}

/**
 * From the home screen to the screen that asks for the microphone.
 *
 * Both screens have a "Start session" button, and the home screen stays in the
 * document, hidden, after the app has moved on. Waiting for the new heading
 * keeps the next tap from being aimed at the button that is no longer shown.
 */
export async function openSession(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByRole("heading", { name: /minutes\. Out loud\./ })).toBeVisible();
}

/** From the home screen to the first second of the preparation minute. */
export async function startSession(page: Page): Promise<void> {
  await openSession(page);
  // This is the tap that opens the microphone.
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByRole("timer", { name: "Preparation time left" })).toBeVisible();
}

/**
 * Waits until the service worker controls the page. It only takes control
 * after it has stored every screen, so from here on the app can start offline.
 */
export async function waitForOfflineSupport(page: Page): Promise<void> {
  // Not an async function: a promise would count as a truthy answer straight away.
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
}

/**
 * Saves a screenshot under tests/e2e/.artifacts when E2E_SCREENSHOTS is set.
 * For looking at the screens by eye. The tests do not compare images.
 */
export async function snapshot(page: Page, name: string, fullPage = false): Promise<void> {
  if (!process.env.E2E_SCREENSHOTS) return;
  const dir = path.join(__dirname, ".artifacts");
  mkdirSync(dir, { recursive: true });
  // Finish entrance animations first, so a screen is never caught half faded in.
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage, animations: "disabled" });
}

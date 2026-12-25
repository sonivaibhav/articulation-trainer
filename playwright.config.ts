import { defineConfig } from "@playwright/test";
import { ACCESS_CODE, APP_URL, LOCKED_URL, PORT } from "./tests/e2e/env";

/**
 * End-to-end tests: a production build in demo mode, driven in Chrome with a
 * fake microphone on a phone-sized screen.
 *
 *   npm run test:e2e
 *
 * The browser comes from `npx playwright install chromium`. To use a Chrome
 * that is already installed, set CHROME_PATH to its executable.
 */

/** Sample transcripts and sample coaching, whatever keys are in the local environment files. */
const DEMO = { STT_PROVIDER: "mock", COACH_PROVIDER: "mock" };

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  // One at a time: the tests share one server, and several of them depend on real seconds passing.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 90_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: APP_URL,
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "en-US",
    timezoneId: "America/New_York",
    colorScheme: "dark",
    permissions: ["microphone"],
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      // A generated tone stands in for the microphone, and the permission prompt is answered.
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  // Started one after the other, so the build is finished before the second copy starts.
  webServer: [
    {
      command: `npm run build && npm run start -- --port ${PORT}`,
      url: `${APP_URL}/api/status`,
      env: { ...DEMO, APP_PASSCODE: "" },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
    {
      command: `npm run start -- --port ${PORT + 1}`,
      url: `${LOCKED_URL}/api/status`,
      env: { ...DEMO, APP_PASSCODE: ACCESS_CODE },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});

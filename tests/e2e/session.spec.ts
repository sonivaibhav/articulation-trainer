import { expect, openSession, seconds, snapshot, startClock, startSession, tab, takeClock, test } from "./support";

test.describe("the daily session", () => {
  test("runs from the first tap to the streak screen", async ({ page }) => {
    let carried = "";
    await startClock(page);
    await page.goto("/");

    await test.step("home offers today's session and says it is in demo mode", async () => {
      await expect(page.getByRole("heading", { name: "Good morning" })).toBeVisible();
      await expect(page.getByText("Demo mode.")).toBeVisible();
      await expect(page.getByText("10 minutes", { exact: true })).toBeVisible();
      await snapshot(page, "01-home", true);
    });

    await test.step("one minute to prepare", async () => {
      await startSession(page);
      await expect(page.getByRole("timer", { name: "Preparation time left" })).toHaveText(/^(1:00|0:5\d)$/);
      await page.getByLabel(/Your point in one sentence/).fill("We need two more people to hit the date.");
      await snapshot(page, "02-prepare", true);
    });

    await test.step("take 1 starts when the minute is up and stops at its limit", async () => {
      await page.clock.fastForward(seconds(60));
      await expect(page.getByText("Take 1 of 3 · First take")).toBeVisible();
      await expect(takeClock(page)).toBeVisible();
      await expect(page.getByRole("button", { name: "I am done" })).toBeEnabled();
      await snapshot(page, "03-take-1");
      await page.clock.fastForward(seconds(120));
      await expect(page.getByText("Take 1 saved")).toBeVisible();
    });

    await test.step("the break gives one thing to fix, and can be skipped", async () => {
      await expect(page.getByText("From your coach, for the next take")).toBeVisible();
      await expect(page.getByText("Next · Take 2 of 3")).toBeVisible();
      await snapshot(page, "04-break-1");
      await page.getByRole("button", { name: "Start now" }).click();
    });

    await test.step("take 2 can be ended by hand", async () => {
      await expect(page.getByText("Take 2 of 3 · Sharpen")).toBeVisible();
      await expect(takeClock(page)).toBeVisible();
      await page.clock.fastForward(seconds(92));
      await expect(page.getByText("Past your target. Land it.")).toBeVisible();
      await snapshot(page, "05-take-2-past-target");
      await page.getByRole("button", { name: "I am done" }).click();
      await expect(page.getByText("Take 2 saved")).toBeVisible();
    });

    await test.step("the follow-up question is shown, then take 3 starts by itself", async () => {
      await expect(page.getByText("They ask", { exact: true })).toBeVisible();
      await snapshot(page, "06-break-2");
      await page.clock.fastForward(seconds(15));
      await expect(page.getByText("Take 3 of 3 · Curveball")).toBeVisible();
      await expect(takeClock(page)).toBeVisible();
      await page.clock.fastForward(seconds(105));
    });

    await test.step("the review scores all three takes and plays them back", async () => {
      await expect(page.getByRole("button", { name: "Finish session" })).toBeVisible();
      await expect(page.getByText(/out of 100 ·/)).toBeVisible({ timeout: 20_000 });
      const tabs = page.getByRole("tablist", { name: "Takes" }).getByRole("tab");
      await expect(tabs).toHaveCount(3);
      for (const [index, title] of ["First take", "Sharpen", "Curveball"].entries()) {
        await expect(tabs.nth(index)).toHaveText(new RegExp(`^${title}\\s*\\d+$`));
        await tabs.nth(index).click();
        const panel = page.getByRole("tabpanel");
        await expect(panel.getByText("What you said")).toBeVisible();
        await expect(panel.getByText("Executive rewrite")).toBeVisible();
        await expect(panel.getByRole("button", { name: `Play take ${index + 1}` })).toBeEnabled();
      }
      await snapshot(page, "07-review", true);

      // The last take's cue is the one to carry forward.
      carried = await page
        .getByRole("tabpanel")
        .getByText("Carry into your next session")
        .locator("xpath=following-sibling::p")
        .innerText();
      expect(carried.length).toBeGreaterThan(5);

      // The recording made a moment ago is on the device and plays.
      await page.getByRole("button", { name: "Play take 3" }).click();
      await expect(page.getByRole("button", { name: "Pause take 3" })).toBeVisible();
      await page.getByRole("button", { name: "Pause take 3" }).click();
    });

    await test.step("finishing shows the streak and marks today as done", async () => {
      await page.getByRole("button", { name: "Finish session" }).click();
      await expect(page.getByText("day streak", { exact: true })).toBeVisible();
      // The streak screen and the home screen repeat the cue the review ended on.
      await expect(page.getByText(carried, { exact: true }).filter({ visible: true })).toHaveCount(1);
      await snapshot(page, "08-streak");
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(page.getByRole("link", { name: "Review today's session" })).toBeVisible();
      await expect(page.getByText(carried, { exact: true }).filter({ visible: true })).toHaveCount(1);
      await expect(page.getByText("1-day streak. 2 more days to reach 3.")).toBeVisible();
      await snapshot(page, "09-home-done", true);
    });

    await test.step("the session is listed under Progress, marked as a demo", async () => {
      await tab(page, "Progress").click();
      await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
      await expect(page.getByText("Trends start with your first reviewed session")).toBeVisible();
      const row = page.getByRole("listitem").filter({ hasText: "Today" });
      await expect(row.getByText("Demo")).toBeVisible();
    });
  });

  test("can be picked up after it was interrupted", async ({ page }) => {
    await startClock(page);
    await page.goto("/");
    await startSession(page);

    await test.step("record the first take, then leave", async () => {
      await page.getByRole("button", { name: "I am ready, start take 1" }).click();
      await expect(takeClock(page)).toBeVisible();
      await page.clock.fastForward(seconds(20));
      await page.getByRole("button", { name: "I am done" }).click();
      await expect(page.getByText("Take 1 saved")).toBeVisible();

      await page.getByRole("button", { name: "End session" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "End session" }).click();
    });

    await test.step("home offers to continue, also after the app was closed", async () => {
      await expect(page.getByText("Take 2 of 3 is next. Your earlier takes are saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByText("Take 2 of 3 is next. Your earlier takes are saved.")).toBeVisible();
      await snapshot(page, "10-home-unfinished", true);
      await page.getByRole("link", { name: "Continue session" }).click();
    });

    await test.step("the session continues with take 2", async () => {
      await expect(page.getByRole("heading", { name: "Pick up at take 2 of 3." })).toBeVisible();
      await page.getByRole("button", { name: "Continue session" }).click();
      await expect(page.getByText("Picking up where you left off")).toBeVisible();
      await page.getByRole("button", { name: "Start now" }).click();
      await expect(page.getByText("Take 2 of 3 · Sharpen")).toBeVisible();
      await expect(takeClock(page)).toBeVisible();
      await page.clock.fastForward(seconds(20));
      await page.getByRole("button", { name: "I am done" }).click();
      await expect(page.getByText("Take 2 saved")).toBeVisible();
    });
  });

  test("explains what to do when the microphone is blocked", async ({ page }) => {
    // The browser answers the permission request with a refusal.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    });
    await page.goto("/");
    await openSession(page);
    await page.getByRole("button", { name: "Start session" }).click();

    await expect(page.getByText("Microphone problem")).toBeVisible();
    await expect(page.getByText(/Microphone access was blocked\. Allow the microphone for this site/)).toBeVisible();
    // Nothing started: the same button is there for another try.
    await expect(page.getByRole("button", { name: "Start session" })).toBeEnabled();
    await expect(page.getByRole("timer")).toHaveCount(0);
    await snapshot(page, "11-microphone-blocked", true);
  });
});

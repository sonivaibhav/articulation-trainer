import { expect, seconds, snapshot, startClock, startSession, tab, takeClock, test, waitForOfflineSupport } from "./support";

test.describe("without a connection", () => {
  test("the app opens, records a take and reviews it once the connection is back", async ({
    page,
    context,
    problems,
  }) => {
    await startClock(page);
    await page.goto("/");
    await waitForOfflineSupport(page);

    await context.setOffline(true);

    await test.step("every main screen opens from the device", async () => {
      await page.reload();
      await expect(page.getByText("You are offline")).toBeVisible();
      await expect(page.getByRole("button", { name: "Start session" })).toBeVisible();
      await snapshot(page, "30-home-offline", true);

      await tab(page, "Progress").click();
      await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
      await tab(page, "Settings").click();
      await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
      await tab(page, "Today").click();
    });

    await test.step("a take is recorded and kept for later", async () => {
      await startSession(page);
      await page.getByRole("button", { name: "I am ready, start take 1" }).click();
      await expect(takeClock(page)).toBeVisible();
      await page.clock.fastForward(seconds(20));
      await page.getByRole("button", { name: "I am done" }).click();
      await expect(page.getByText("Take 1 saved")).toBeVisible();
      // The transcript needs the network, and the screen says so instead of looking busy.
      await expect(
        page.getByText("You are offline. This take is saved and will be reviewed when you are back online."),
      ).toBeVisible();
      await snapshot(page, "31-break-offline");
    });

    await test.step("it is reviewed as soon as the connection returns", async () => {
      await context.setOffline(false);
      await expect(page.getByText("From your coach, for the next take")).toBeVisible();
    });

    // Requests that failed while offline are logged by the browser. That is expected here.
    problems.length = 0;
  });
});

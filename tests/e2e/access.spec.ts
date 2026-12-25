import { ACCESS_CODE, LOCKED_URL } from "./env";
import { expect, snapshot, tab, test } from "./support";

// A deployment with APP_PASSCODE set, so that strangers cannot use its keys.
test.use({ baseURL: LOCKED_URL });

test.describe("a deployment protected by an access code", () => {
  test("asks for the code once and remembers it", async ({ page }) => {
    await page.goto("/");

    await test.step("home says what is missing", async () => {
      await expect(page.getByText("Access code needed")).toBeVisible();
      await snapshot(page, "40-access-code-needed", true);
      await page.getByRole("link", { name: "Enter the code" }).click();
      await expect(page.getByText("Enter the code to turn on transcripts and coaching.")).toBeVisible();
    });

    await test.step("a wrong code is refused", async () => {
      await page.getByLabel("Access code").fill("not-the-code");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("The server did not accept this code.")).toBeVisible();
    });

    await test.step("the right code is accepted and kept on the device", async () => {
      await page.getByLabel("Access code").fill(ACCESS_CODE);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Code accepted.")).toBeVisible();
      await snapshot(page, "41-access-code-accepted", true);

      await page.reload();
      await expect(page.getByText("The saved code is accepted.")).toBeVisible();
      await tab(page, "Today").click();
      await expect(page.getByRole("button", { name: "Start session" })).toBeVisible();
      await expect(page.getByText("Access code needed")).toHaveCount(0);
    });
  });

  test("the paid routes refuse requests without the code", async ({ request }) => {
    const body = {
      headers: { "Content-Type": "audio/webm" },
      data: Buffer.from("not really audio"),
    };
    const refused = await request.post(`${LOCKED_URL}/api/transcribe`, body);
    expect(refused.status()).toBe(401);
    expect(await refused.json()).toMatchObject({ error: { code: "passcode_required" } });

    const wrong = await request.post(`${LOCKED_URL}/api/transcribe`, {
      ...body,
      headers: { ...body.headers, "x-app-passcode": "not-the-code" },
    });
    expect(wrong.status()).toBe(401);
  });
});

import { expect, test } from "@playwright/test";

// Temporary: fails on purpose to show that CI attaches the screenshot.
test("fails on purpose", async ({ page }) => {
  await page.goto("/chat");
  await expect(page.getByText("this text does not exist")).toBeVisible({ timeout: 2_000 });
});

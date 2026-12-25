import { expect, test, type Page } from "@playwright/test";

import { createChat, openChat, unique } from "./helpers";

// The Send button and every message stay inside the screen (CHAT-UI-04).
async function expectInside(page: Page, width: number) {
  for (const element of [
    page.getByRole("button", { name: "Send message" }),
    page.locator('[data-role="user"]').last(),
    page.locator('[data-role="assistant"]').last(),
  ]) {
    const box = (await element.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  }
}

const long = () => `${unique("long")} https://example.com/${"a".repeat(160)} ${"b".repeat(90)}`;

for (const width of [320, 360, 390]) {
  test(`nothing sticks out at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 700 });
    const message = long();
    const chatId = await createChat(request, message);
    await openChat(page, chatId, message.slice(0, 40));
    await expectInside(page, width);
  });
}

test("nothing sticks out of the widget", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open assistant chat" }).click();
  const box = page.getByRole("textbox").last();
  await box.fill(long());
  await box.press("Enter");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("I received");
  await expectInside(page, 320);
});

test("a chat can be renamed from the drawer with the keyboard alone", async ({ page, request }) => {
  const title = unique("renameme");
  await openChat(page, await createChat(request, title), title);
  await page.getByRole("button", { name: "Conversation history" }).press("Enter");
  const history = page.getByRole("dialog", { name: "Conversations" });
  await history.getByRole("button", { name: `Actions for ${title}` }).press("Enter");
  await page.getByRole("menuitem", { name: "Rename" }).press("Enter");

  const renamed = unique("renamed");
  await page.getByLabel("Title").fill(renamed);
  await page.getByLabel("Title").press("Enter");
  await expect(history.getByRole("button", { name: renamed, exact: true })).toBeVisible();
});

test("a quick-start card works from the keyboard", async ({ page }) => {
  await page.goto("/chat");
  await page.getByRole("button", { name: "Create a project" }).press("Enter");
  await expect(page.getByRole("textbox").last()).toHaveValue("Create a new project called ");
});

import { expect, test, type Page } from "@playwright/test";

import { createChat, openChat, post, replies, scripted, send, unique } from "./helpers";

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

test("an action reads in plain words, and Open shows the task on its board", async ({ page, request }) => {
  const name = unique("words");
  const chatId = await createChat(request, scripted(name, [{ tool: "save_project", input: { name } }]));
  const read = async () => (await request.get(`/api/chat/conversations/${chatId}`)).json();
  const last = async () => (await read()).messages.at(-1).toolCalls.at(-1).result as string;
  const { projectId } = JSON.parse(await last());
  await (
    await post(request, {
      conversationId: chatId,
      message: scripted("look", [{ tool: "get_project_board", input: { projectId } }]),
    })
  ).text();
  const columnId = JSON.parse(await last()).columns[0].id;

  await openChat(page, chatId, name);
  const title = unique("Login screen");
  await send(page, scripted("add", [{ tool: "save_task", input: { projectId, columnId, title } }, { text: "Added." }]));
  const reply = replies(page).last();
  await expect(reply).toContainText("Added.");
  await expect(reply).toContainText(`Created task: ${title}`);
  await expect(reply).not.toContainText("save_task");
  await expect(reply).not.toContainText(projectId);

  // The details stay one click away.
  await reply.getByRole("button", { name: `Created task: ${title}` }).click();
  await expect(reply).toContainText("save_task");

  await reply.getByRole("link", { name: `Open Created task: ${title}` }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}\\?task=`));
  await expect(page.getByRole("dialog")).toContainText(title);
});

test("tasks found are shown as cards that open the task", async ({ page, request }) => {
  const name = unique("cards");
  const chatId = await createChat(request, scripted(name, [{ tool: "save_project", input: { name } }]));
  const last = async () =>
    (await (await request.get(`/api/chat/conversations/${chatId}`)).json()).messages.at(-1).toolCalls.at(-1).result as string;
  const { projectId } = JSON.parse(await last());
  const act = async (tool: string, input: object) => {
    await (await post(request, { conversationId: chatId, message: scripted(tool, [{ tool, input }]) })).text();
    return JSON.parse(await last());
  };
  const board = await act("get_project_board", { projectId });
  const title = unique("Pay rent");
  await act("save_task", { projectId, columnId: board.columns[0].id, title, priority: "HIGH", dueDate: "2030-01-15" });

  await openChat(page, chatId, name);
  await send(page, scripted("due", [{ tool: "find_tasks", input: { projectId } }, { text: "One task." }]));
  const card = replies(page).last().getByRole("list", { name: "Tasks found" }).getByRole("link", { name: title });
  await expect(card).toContainText("To Do");
  await expect(card).toContainText("high");
  await expect(card).toContainText(/Due .*15/);
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}\\?task=`));
  await expect(page.getByRole("dialog")).toContainText(title);
});

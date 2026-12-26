import { expect, test, type APIRequestContext } from "@playwright/test";

import { createChat, openChat, post, replies, scripted, send, unique } from "./helpers";

// A project made through the assistant, with its id read back from the chat.
async function makeProject(request: APIRequestContext) {
  const name = unique("doomed");
  const chatId = await createChat(request, scripted(name, [{ tool: "save_project", input: { name } }]));
  const chat = await (await request.get(`/api/chat/conversations/${chatId}`)).json();
  const [call] = (chat.messages as { toolCalls: { result: string }[] }[]).flatMap((m) => m.toolCalls);
  return { name, chatId, projectId: (JSON.parse(call.result) as { projectId: string }).projectId };
}

const askToDelete = (projectId: string) =>
  scripted("remove", [
    { tool: "delete_project", input: { projectId } },
    { text: "It is waiting for you." },
  ]);

const projectExists = async (request: APIRequestContext, chatId: string, projectId: string) => {
  const chat = await post(request, {
    conversationId: chatId,
    message: scripted(unique("check"), [{ tool: "get_project_board", input: { projectId } }]),
  });
  return !(await chat.text()).includes(`Project ${projectId} not found`);
};

test("a project is deleted only after Delete is pressed, and only once", async ({ page, request, context }) => {
  const { name, chatId, projectId } = await makeProject(request);
  await openChat(page, chatId, name);
  await send(page, askToDelete(projectId));

  const card = page.getByRole("group", { name: `Delete project “${name}”` });
  await expect(card).toContainText("3 columns, 0 tasks");
  await expect(replies(page).last()).toContainText("It is waiting for you.");
  await expect(page.getByRole("button", { name: "Stop generating" })).toHaveCount(0);

  // A second tab, and a refresh, show the same open card.
  const other = await context.newPage();
  await openChat(other, chatId, name);
  await page.reload();
  await expect(card.getByRole("button", { name: "Delete" })).toBeVisible();

  // By keyboard.
  await card.getByRole("button", { name: "Delete" }).focus();
  await page.keyboard.press("Enter");
  await expect(card.getByRole("status")).toHaveText("Deleted");
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(page.getByText(`Deleted the project “${name}”.`)).toBeVisible();

  const stale = other.getByRole("group", { name: `Delete project “${name}”` });
  await stale.getByRole("button", { name: "Delete" }).click();
  await expect(other.getByText("This request was already answered or has expired.")).toBeVisible();
  await expect(stale.getByRole("button")).toHaveCount(0);

  await page.reload();
  await expect(card.getByRole("status")).toHaveText("Deleted");
});

test("Cancel keeps it", async ({ page, request }) => {
  const { name, chatId, projectId } = await makeProject(request);
  await openChat(page, chatId, name);
  await send(page, askToDelete(projectId));
  const card = page.getByRole("group", { name: `Delete project “${name}”` });
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("status")).toHaveText("Cancelled — nothing was deleted");
  expect(await projectExists(request, chatId, projectId)).toBe(true);
});

test("a typed yes answers the open card", async ({ page, request }) => {
  const { name, chatId, projectId } = await makeProject(request);
  await openChat(page, chatId, name);
  await send(page, askToDelete(projectId));
  const card = page.getByRole("group", { name: `Delete project “${name}”` });
  await expect(card.getByRole("button", { name: "Delete" })).toBeEnabled();
  await send(page, "yes");
  await expect(card.getByRole("status")).toHaveText("Deleted");
  expect(await projectExists(request, chatId, projectId)).toBe(false);
});

test("an older app is asked in words, and yes deletes", async ({ request }) => {
  const { chatId, projectId } = await makeProject(request);
  // No `approvals` flag and no turn id, as installed apps send.
  const asked = await post(request, { conversationId: chatId, message: askToDelete(projectId) });
  expect(await asked.text()).toContain('reply \\"yes\\"');
  expect(await projectExists(request, chatId, projectId)).toBe(true);

  await post(request, { conversationId: chatId, message: askToDelete(projectId) });
  const answered = await post(request, { conversationId: chatId, message: "yes" });
  expect(await answered.text()).toContain("Deleted the project");
  expect(await projectExists(request, chatId, projectId)).toBe(false);
});

test("another message drops the open card", async ({ page, request }) => {
  const { name, chatId, projectId } = await makeProject(request);
  await openChat(page, chatId, name);
  await send(page, askToDelete(projectId));
  const card = page.getByRole("group", { name: `Delete project “${name}”` });
  await expect(card.getByRole("button", { name: "Delete" })).toBeEnabled();
  await send(page, "never mind, what is on my boards?");
  await expect(replies(page).last()).toContainText("never mind");
  await page.reload();
  await expect(card.getByRole("status")).toHaveText("Cancelled — nothing was deleted");
});

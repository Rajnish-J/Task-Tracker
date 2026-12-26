import { expect, test, type APIRequestContext } from "@playwright/test";

import { createChat, openChat, post, replies, scripted, send, unique } from "./helpers";

type Call = { name: string; ok: boolean; result: string };

async function toolCalls(request: APIRequestContext, chatId: string) {
  const chat = await (await request.get(`/api/chat/conversations/${chatId}`)).json();
  return (chat.messages as { toolCalls: Call[] }[]).flatMap((message) => message.toolCalls);
}

// Runs one action in a chat and reads back what it returned.
async function run(request: APIRequestContext, chatId: string, tool: string, input: object) {
  const response = await post(request, {
    conversationId: chatId,
    message: scripted(unique(tool), [{ tool, input }]),
  });
  await response.text();
  return (await toolCalls(request, chatId)).at(-1)!;
}

async function makeTask(request: APIRequestContext) {
  const name = unique("list");
  const chatId = await createChat(request, scripted(name, [{ tool: "save_project", input: { name } }]));
  const [made] = await toolCalls(request, chatId);
  const projectId = (JSON.parse(made.result) as { projectId: string }).projectId;
  const board = JSON.parse((await run(request, chatId, "get_project_board", { projectId })).result);
  const columnId = (board.columns as { id: string }[])[0].id;
  const task = await run(request, chatId, "save_task", { projectId, columnId, title: "Checklist" });
  return { chatId, projectId, taskId: (JSON.parse(task.result) as { taskId: string }).taskId };
}

test("a checklist is added in order, and one bad item fails alone", async ({ request }) => {
  const { chatId, projectId, taskId } = await makeTask(request);
  const titles = Array.from({ length: 6 }, (_, at) => `Item ${at + 1}`);
  const items = [...titles.slice(0, 2), "x", ...titles.slice(2)].map((title) => ({ title }));

  const added = await run(request, chatId, "add_checklist_items", { projectId, taskId, items });
  expect(added.result).toContain("Created 6 of 7 checklist items");
  expect(added.result).toContain('"x"');

  const task = JSON.parse((await run(request, chatId, "get_task", { projectId, taskId })).result);
  const found = JSON.stringify(task).match(/Item \d+/g);
  expect(found).toEqual(titles);
});

test("a full checklist is changed in one go", async ({ request }) => {
  const { chatId, projectId, taskId } = await makeTask(request);
  const about = { projectId, taskId };
  const items = Array.from({ length: 25 }, (_, at) => ({ title: `Item ${at + 1}`, description: "Keep" }));
  const added = await run(request, chatId, "add_checklist_items", { ...about, items });
  const ids = (JSON.parse(added.result) as { storyTaskIds: string[] }).storyTaskIds;

  // One edit, one field removed, one item that is not there; null changes nothing.
  const edited = await run(request, chatId, "update_checklist_items", {
    ...about,
    items: [
      { itemId: ids[0], title: "Renamed", description: null },
      { itemId: ids[1], clear: ["description"] },
      { itemId: "missing", isDone: true },
      { itemId: ids[2], dueDate: "2027-02-31" },
    ],
  });
  expect(edited.result).toContain("Updated 2 of 4 items");
  expect(edited.result).toContain("missing");
  expect(edited.result).toContain(ids[2]);

  const done = await run(request, chatId, "update_checklist_items", {
    ...about,
    items: ids.map((itemId) => ({ itemId, isDone: true })),
  });
  expect(done.result).toContain('"updated":25');

  // All done moves the task.
  const board = JSON.parse((await run(request, chatId, "get_project_board", { projectId })).result);
  const lane = (board.columns as { name: string; tasks: { checklist: object }[] }[]).find((c) => c.name === "Done")!;
  expect(lane.tasks[0].checklist).toEqual({ done: 25, total: 25 });

  // The saved result is cut short, so only its first items are read.
  const { result } = await run(request, chatId, "get_task", about);
  const [first, second, third] = result.slice(result.indexOf('"checklist":[')).split("},{");
  expect(first).toContain('"title":"Renamed","description":"Keep"');
  expect(second).toContain('"title":"Item 2","priority"');
  expect(third).toContain('"title":"Item 3","description":"Keep"');
  expect(third).not.toContain("dueDate");
});

test("a busy AI is waited for, and the wait is shown", async ({ page, request }) => {
  const name = unique("busy");
  const chatId = await createChat(request, name);
  await openChat(page, chatId, name);

  await send(page, scripted("now", [{ error: 429, retryAfter: 4, times: 1, text: "Here now." }]));
  await expect(page.getByText(/The AI is busy, continuing in \d s/)).toBeVisible();
  await expect(replies(page).last()).toContainText("Here now.");
});

test("giving up says what was and was not done", async ({ page, request }) => {
  const name = unique("half");
  const chatId = await createChat(request, name);
  await openChat(page, chatId, name);

  await send(
    page,
    scripted("make two", [
      { tool: "save_project", input: { name: `${name}-one` } },
      { error: 429, retryAfter: 600, times: 9 },
    ]),
  );
  await expect(replies(page).last()).toContainText("Done before it stopped:");
  await expect(replies(page).last()).toContainText(`• Created project: ${name}-one`);
  await expect(replies(page).last()).toContainText("Anything else you asked for was not done.");
});

test("a limited model hands over to the backup, which says so", async ({ page, request }) => {
  const name = unique("backup");
  const chatId = await createChat(request, name);
  await openChat(page, chatId, name);

  await send(
    page,
    scripted("make one", [
      { tool: "save_project", input: { name: `${name}-made` } },
      { error: 429, retryAfter: 600, on: "openai/gpt-oss-120b", text: "Made it." },
    ]),
  );
  const answered = page.getByText("Answered by Gemini 3.5 Flash-Lite, the backup model");
  await expect(replies(page).last()).toContainText("Made it.");
  await expect(answered).toBeVisible();

  // It ran once, and the note is still there after a refresh.
  expect((await toolCalls(request, chatId)).filter((call) => call.name === "save_project")).toHaveLength(1);
  await page.reload();
  await expect(answered).toBeVisible();
});

test("a backup that fails is not named as the one that answered", async ({ page, request }) => {
  const name = unique("broken-backup");
  const chatId = await createChat(request, name);
  await openChat(page, chatId, name);

  // The first model is limited once; the backup refuses; the first then answers.
  await send(page, scripted("now", [{ error: 429, retryAfter: 40, times: 1, elsewhere: 400, on: "openai/gpt-oss-120b", text: "Here after all." }]));
  await expect(replies(page).last()).toContainText("Here after all.");
  await expect(page.getByText(/the backup model/)).toHaveCount(0);
});

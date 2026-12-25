import { expect, test, type APIRequestContext } from "@playwright/test";

import { createChat, post, scripted, unique } from "./helpers";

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

test("a full checklist is added in order, and one bad item fails alone", async ({ request }) => {
  const { chatId, projectId, taskId } = await makeTask(request);
  const titles = Array.from({ length: 24 }, (_, at) => `Item ${at + 1}`);
  const items = [...titles.slice(0, 2), "x", ...titles.slice(2)].map((title) => ({ title }));

  const added = await run(request, chatId, "add_checklist_items", { projectId, taskId, items });
  expect(added.result).toContain("Created 24 of 25 checklist items");
  expect(added.result).toContain('"x"');

  const task = JSON.parse((await run(request, chatId, "get_task", { projectId, taskId })).result);
  const found = JSON.stringify(task).match(/Item \d+/g);
  expect(found).toEqual(titles);
});

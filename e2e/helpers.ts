import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { BASE_URL } from "./env";

// A message that makes the scripted AI follow `steps` (lib/ai/scripted-model.md).
export const scripted = (label: string, steps: object[]) =>
  `${label} [script] ${JSON.stringify(steps)}`;

// Unique per test, so chats left by earlier tests never match.
export const unique = (label: string) => `${label}-${Math.random().toString(36).slice(2, 8)}`;

export const post = (request: APIRequestContext, data: object) =>
  request.post("/api/chat", { headers: { origin: BASE_URL }, data });

// A saved chat made through the API, for tests that start from one.
export async function createChat(request: APIRequestContext, message: string) {
  const response = await post(request, { message });
  expect(response.ok()).toBeTruthy();
  const id = /"conversationId":"([^"]+)"/.exec(await response.text())?.[1];
  expect(id).toBeTruthy();
  return id!;
}

export const composer = (page: Page) => page.getByRole("textbox").last();
export const userMessages = (page: Page) => page.locator('[data-role="user"]');
export const replies = (page: Page) => page.locator('[data-role="assistant"]');

export async function send(page: Page, text: string) {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

export async function openChat(page: Page, id: string, firstMessage: string) {
  await page.goto(`/chat/${id}`);
  await expect(userMessages(page).filter({ hasText: firstMessage })).toBeVisible();
}

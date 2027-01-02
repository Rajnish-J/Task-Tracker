import { expect, test } from "@playwright/test";

import { BASE_URL, STORAGE_STATE } from "./env";
import { composer, createChat, openChat, post, replies, scripted, send, unique, userMessages } from "./helpers";

test("the first message in a new chat gets its reply", async ({ page }) => {
  const message = unique("first");
  await page.goto("/dashboard");
  await page.goto("/chat");
  // Records a flash of the start page or the loader, however brief.
  await page.evaluate(() => {
    new MutationObserver(() => {
      const sent = document.querySelector('[data-role="user"]');
      if (sent) document.body.dataset.sent = "yes";
      if (
        document.body.dataset.sent &&
        /Loading conversation…|Quick start with popular actions/.test(document.body.innerText)
      ) {
        document.body.dataset.flashed = "yes";
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await send(page, message);
  await expect(replies(page)).toContainText(`I received: ${message}`);
  await expect(page).toHaveURL(/\/chat\/.+/);
  await expect(page.locator("body")).not.toHaveAttribute("data-flashed", "yes");

  await page.reload();
  await expect(userMessages(page)).toHaveText([message]);
  await expect(replies(page)).toContainText(`I received: ${message}`);

  // Back leaves the chat rather than returning to an empty one.
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a follow-up is answered and survives a refresh", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  const second = unique("follow");
  await send(page, second);
  await expect(replies(page).last()).toContainText(second);

  await page.reload();
  await expect(userMessages(page)).toHaveText([first, second]);
  await expect(replies(page).last()).toContainText(second);
});

test("Stop ends the reply", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  await send(page, scripted("slow", [{ delayMs: 30_000, text: "too late" }]));
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  await expect(page.getByText("too late", { exact: true })).toHaveCount(0);
});

test("switching chats shows the chosen one", async ({ page, request }) => {
  const a = unique("alpha");
  const b = unique("bravo");
  await createChat(request, a);
  await openChat(page, await createChat(request, b), b);
  await page.getByRole("button", { name: "Conversation history" }).click();
  await page.getByRole("dialog").getByRole("button", { name: a, exact: true }).click();
  await expect(userMessages(page)).toHaveText([a]);
});

test("deleting a chat asks first", async ({ page, request }) => {
  const title = unique("doomed");
  await openChat(page, await createChat(request, title), title);
  await page.getByRole("button", { name: "Conversation history" }).click();
  const history = page.getByRole("dialog", { name: "Conversations" });
  const row = history.getByRole("listitem").filter({ hasText: title });
  await row.hover();
  await row.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByText("Delete chat?")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/chat$/);
  // Ask the server again: the drawer loads its list afresh after a reload.
  await page.reload();
  await page.getByRole("button", { name: "Conversation history" }).click();
  await expect(history.getByRole("listitem").first()).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("the widget answers a new chat", async ({ page }) => {
  const message = unique("widget");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open assistant chat" }).click();
  await send(page, message);
  await expect(replies(page)).toContainText(`I received: ${message}`);
});

test("an AI error is explained", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  await send(page, scripted("limit", [{ error: 429 }]));
  await expect(page.getByText(/Groq rate-limited/).first()).toBeVisible();
  // Nothing came back, so the text is handed back to try again.
  await expect(composer(page)).toHaveValue(/^limit /);
});

test("nothing can be sent while a chat is loading", async ({ page, request }) => {
  const first = unique("seed");
  const id = await createChat(request, first);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/api/chat/conversations/${id}?*`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/chat/${id}`);
  await expect(page.getByText("Loading conversation…")).toBeVisible();
  await composer(page).fill("early");
  await composer(page).press("Enter");
  await expect(page.getByRole("button", { name: "Send message" })).toBeDisabled();
  release();
  await expect(userMessages(page)).toHaveText([first]);
  await expect(composer(page)).toHaveValue("early");
  await composer(page).press("Enter");
  await expect(replies(page).last()).toContainText("early");
});

test("a cancelled message is not sent to the AI later", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  const cancelled = unique("cancelled");
  // Stop only once the server has the message: a response means it is saved.
  const accepted = page.waitForResponse("**/api/chat");
  await send(page, scripted(cancelled, [{ delayMs: 30_000, text: "too late" }]));
  await accepted;
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.getByText("Not answered")).toBeVisible();
  const next = unique("next");
  await send(page, next);
  await expect(replies(page).last()).toContainText(next);
  // The cancelled request is in the history only with a note not to carry it out.
  await expect(replies(page).last()).toContainText("[told not to continue]");
  await page.reload();
  await expect(page.getByText("Not answered")).toBeVisible();
});

test("a failed send keeps the typed text", async ({ page }) => {
  await page.route("**/api/chat", (route) =>
    route.fulfill({ status: 500, json: { error: "Server is down" } }),
  );
  await page.goto("/chat");
  await send(page, "keep me");
  await expect(page.getByText("Server is down").first()).toBeVisible();
  await expect(composer(page)).toHaveValue("keep me");
});

test("offline and over-long messages stay in the box", async ({ page }) => {
  await page.route("**/api/chat", (route) => route.abort("internetdisconnected"));
  await page.goto("/chat");
  await send(page, "offline text");
  await expect(page.getByRole("heading", { name: "Ask anything" })).toBeVisible();
  await expect(composer(page)).toHaveValue("offline text");

  const long = "x".repeat(20_001);
  await composer(page).fill(long);
  await expect(page.getByText("20,001 / 20,000")).toBeVisible();
  await composer(page).press("Enter");
  await expect(page.getByText(/too long/).first()).toBeVisible();
  await expect(composer(page)).toHaveValue(long);
});

test("a missing chat says so", async ({ page }) => {
  await page.goto("/chat/does-not-exist");
  await expect(page.getByRole("heading", { name: "Chat not found" })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ask anything" })).toBeVisible();
});

test("a chat that fails to load can be retried", async ({ page, request }) => {
  const first = unique("seed");
  const id = await createChat(request, first);
  let down = true;
  await page.route(`**/api/chat/conversations/${id}?*`, (route) =>
    down ? route.fulfill({ status: 500, json: {} }) : route.continue(),
  );
  await page.goto(`/chat/${id}`);
  await expect(page.getByRole("heading", { name: "Could not load this chat" })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  down = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(userMessages(page)).toHaveText([first]);
});

const turnId = () => unique("turn-test");

test("the same message sent twice creates one task", async ({ request }) => {
  const section = unique("once");
  const data = {
    turnId: turnId(),
    message: scripted("make", [{ tool: "save_section", input: { name: section } }]),
  };
  // Both at once, as with a double tap, then once more, as with a retry.
  const [first, second] = await Promise.all([post(request, data), post(request, data)]);
  const third = await post(request, data);
  for (const response of [first, second, third]) expect(response.status()).toBe(200);
  const bodies = await Promise.all([first, second, third].map((response) => response.text()));
  expect(bodies.filter((body) => body.includes('"state":"end"'))).toHaveLength(1);
  expect(bodies.filter((body) => body.includes('"duplicate":true'))).toHaveLength(2);
});

test("a second message to a chat that is replying is turned away", async ({ request }) => {
  const id = await createChat(request, unique("seed"));
  const slow = post(request, {
    conversationId: id,
    message: scripted("slow", [{ delayMs: 8_000, text: "first done" }]),
  });
  await expect
    .poll(async () => {
      const chat = await request.get(`/api/chat/conversations/${id}`);
      return ((await chat.json()) as { messages: unknown[] }).messages.length;
    })
    .toBe(3);
  const second = await post(request, { conversationId: id, message: "me too" });
  expect(second.status()).toBe(409);
  expect((await second.json()).error).toContain("still being written");
  expect(await (await slow).text()).toContain('"saved":true');
});

test("closing the page does not stop the reply", async ({ page, context, request }) => {
  const first = unique("seed");
  const id = await createChat(request, first);
  await openChat(page, id, first);
  const section = unique("left");
  const accepted = page.waitForResponse("**/api/chat");
  await send(
    page,
    scripted("leave", [
      { delayMs: 12_000, tool: "save_section", input: { name: section } },
      { text: "all finished" },
    ]),
  );
  await accepted;
  await page.close();

  // Reopened while it is still running, then watched to the end.
  const again = await context.newPage();
  await again.goto(`/chat/${id}`);
  await expect(again.getByRole("button", { name: "Stop generating" })).toBeVisible();
  await expect(replies(again).last()).toContainText("all finished");
  await expect(again.getByRole("button", { name: "Send message" })).toBeVisible();
});

test("Stop keeps what was written and starts no more actions", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  const section = unique("never");
  await send(
    page,
    scripted("halt", [
      { text: "Looking now.", tool: "list_workspace", input: {} },
      { delayMs: 30_000, tool: "save_section", input: { name: section } },
    ]),
  );
  await expect(replies(page).last()).toContainText("Looking now.");
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.getByText("Stopped", { exact: true })).toBeVisible();

  await page.reload();
  await expect(replies(page).last()).toContainText("Looking now.");
  await expect(page.getByText("Stopped", { exact: true })).toBeVisible();
});

test("an older app stops a reply by disconnecting", async ({ request, playwright }) => {
  const first = unique("seed");
  const id = await createChat(request, first);
  const client = await playwright.request.newContext({
    storageState: STORAGE_STATE,
  });
  const message = scripted("old", [{ delayMs: 30_000, text: "too late" }]);
  // No turn id, and the connection is dropped after a moment.
  await client
    .post(`${BASE_URL}/api/chat`, {
      headers: { origin: BASE_URL },
      data: { conversationId: id, message },
      timeout: 3_000,
    })
    .catch(() => undefined);
  await client.dispose();
  await expect
    .poll(async () => {
      const chat = await request.get(`/api/chat/conversations/${id}`);
      return (await chat.json()) as { activeTurnId: string | null };
    })
    .toMatchObject({ activeTurnId: null });
});

test("text and actions keep their order, live and after a refresh", async ({ page, request }) => {
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  await send(
    page,
    scripted("order", [
      { text: "Looking first.", tool: "list_workspace", input: {} },
      { text: "All done." },
    ]),
  );
  const inOrder = /Looking first\.[\s\S]*Looked at your workspace[\s\S]*All done\./;
  await expect(replies(page).last()).toContainText(inOrder, { useInnerText: true });
  await page.reload();
  await expect(replies(page).last()).toContainText(inOrder, { useInnerText: true });
});

test("a reply started in the widget continues on the full page", async ({ page }) => {
  const message = unique("carry");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open assistant chat" }).click();
  await send(page, scripted(message, [{ delayMs: 6_000, text: "carried over" }]));
  await expect(page.getByRole("button", { name: "Stop generating" })).toBeVisible();
  await page.getByLabel("Open full chat page").click();
  await expect(page).toHaveURL(/\/chat\/.+/);
  await expect(userMessages(page)).toContainText([message]);
  await expect(replies(page).last()).toContainText("carried over");
});

test("switching chats does not lose the reply being written", async ({ page, request }) => {
  const other = unique("other");
  const otherId = await createChat(request, other);
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  await send(page, scripted("away", [{ delayMs: 6_000, text: "still here" }]));
  const history = () => page.getByRole("button", { name: "Conversation history" }).click();
  const pick = (title: string) =>
    page.getByRole("dialog").getByRole("button", { name: title, exact: true }).click();
  await history();
  await pick(other);
  await expect(page).toHaveURL(new RegExp(otherId));
  await expect(userMessages(page)).toHaveText([other]);
  await history();
  await pick(first);
  await expect(userMessages(page)).toHaveCount(2);
  await expect(replies(page).last()).toContainText("still here");
});

test("a dropped connection says so, and Retry repeats nothing", async ({ page, request }) => {
  // Cuts the first reply off in the browser as its action starts. The server
  // carries on, as it would with a real network drop.
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    let cut = false;
    window.fetch = async (input, init) => {
      const response = await real(input, init);
      if (cut || input !== "/api/chat" || !String(init?.body).includes("[script]")) return response;
      cut = true;
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      const body = new ReadableStream({
        async pull(controller) {
          const { value, done } = await reader.read();
          if (done) return controller.close();
          controller.enqueue(value);
          if (decoder.decode(value).includes('"state":"start"')) {
            await new Promise((resolve) => setTimeout(resolve, 200));
            controller.error(new TypeError("network error"));
            void reader.cancel();
          }
        },
      });
      return new Response(body, { status: response.status, headers: response.headers });
    };
  });

  const first = unique("seed");
  const id = await createChat(request, first);
  await openChat(page, id, first);
  const section = unique("dropped");
  await send(
    page,
    scripted("drop", [
      { text: "Half a", tool: "save_section", input: { name: section } },
      { delayMs: 4_000, text: "finished" },
    ]),
  );
  await expect(page.getByText("Connection lost", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Creating section…")).toHaveCount(0);

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(replies(page).last()).toContainText("finished");
  await expect(userMessages(page)).toHaveCount(2);
  const chat = await (await request.get(`/api/chat/conversations/${id}`)).json();
  const actions = (chat.messages as { toolCalls: { state: string }[] }[]).flatMap((m) => m.toolCalls);
  expect(actions.map((call) => call.state)).toEqual(["ok"]);
});

test("the sidebar is right after Stop", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "Phones have no sidebar");
  const first = unique("seed");
  await openChat(page, await createChat(request, first), first);
  const section = unique("counted");
  await send(
    page,
    scripted("count", [
      { tool: "save_section", input: { name: section } },
      { delayMs: 30_000, text: "too late" },
    ]),
  );
  await expect(replies(page).last()).toContainText("Created section:");
  // Stop is held back, so the reply cannot end. The sidebar must not wait for it.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/chat/turns/*/stop", async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.locator('[data-slot="sidebar"]').getByText(section)).toBeVisible({
    timeout: 15_000,
  });
  // Let Stop through, and leave no reply running behind the test.
  release();
  await expect(page.getByRole("button", { name: "Stop generating" })).toHaveCount(0);
});

test("the full page finds a widget chat that got its address on the way", async ({ page }) => {
  // Holds the message in the browser until Open full chat has been pressed, so
  // the link pressed still points at /chat.
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    const held = new Promise<void>((resolve) => {
      addEventListener("click", (event) => {
        if ((event.target as Element).closest('[aria-label="Open full chat page"]')) resolve();
      });
    });
    window.fetch = async (input, init) => {
      if (input === "/api/chat") await held;
      return real(input, init);
    };
  });
  const message = unique("slowpage");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open assistant chat" }).click();
  // The page is slow to arrive, so the chat has its id by the time it does.
  await page.route((url) => url.pathname === "/chat", async (route) => {
    // Only the page itself. Server actions post to the same address, and holding
    // those back one after another keeps the navigation from ever finishing.
    if (route.request().method() === "GET") await new Promise((resolve) => setTimeout(resolve, 8_000));
    await route.continue();
  });
  await send(page, message);
  await page.getByLabel("Open full chat page").click();
  await expect(page).toHaveURL(/\/chat\/.+/);
  await expect(userMessages(page)).toContainText([message]);
  await expect(replies(page).last()).toContainText(`I received: ${message}`);
});

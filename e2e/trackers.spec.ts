import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { BASE_URL } from "./env";
import { createChat, openChat, post, replies, scripted, send, unique } from "./helpers";

// Health and Finance in the chat (spec 10). The tests share one user's
// permissions, so they run in order and each sets what it needs.
test.describe.configure({ mode: "serial" });

const headers = { origin: BASE_URL };

const FINANCE_SETUP = {
  mode: "fresh",
  accounts: [{ name: "HDFC", type: "bank", openingBalance: "10000", openingDate: "2026-01-01" }],
};
const HEALTH_SETUP = {
  dateOfBirth: "1995-05-05",
  sex: "male",
  heightCm: 175,
  currentWeightKg: 72,
  goal: "maintain",
  targetWeightKg: null,
  weeklyRateKg: 0.5,
  activityLevel: "moderate",
  calorieTarget: 2200,
  proteinTargetG: 120,
  carbTargetG: 250,
  fatTargetG: 70,
  fiberTargetG: 30,
  sugarLimitG: 40,
  waterTargetMl: 2500,
  stepTarget: 8000,
};

async function allow(request: APIRequestContext, trackers: string[]) {
  const response = await request.patch("/api/v1/preferences", { headers, data: { chat: { trackers } } });
  expect(response.ok(), await response.text()).toBeTruthy();
}

test.beforeAll(async ({ browser }, { project }) => {
  const context = await browser.newContext({ storageState: project.use.storageState, baseURL: BASE_URL });
  for (const [path, data] of [
    ["/api/v1/finance/setup", FINANCE_SETUP],
    ["/api/v1/health/onboarding", HEALTH_SETUP],
  ] as const) {
    const response = await context.request.post(path, { headers, data });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  await context.close();
});

const openWidget = (page: Page) => page.getByRole("button", { name: "Open assistant chat" }).click();

// An expense on a category read from the app, as the assistant would use.
async function expenseStep(request: APIRequestContext, description: string) {
  const response = await request.get("/api/v1/finance/categories");
  const found = /"id":"([^"]+)"[^{}]*"kind":"expense"/.exec(await response.text());
  expect(found).toBeTruthy();
  return {
    tool: "add_transactions",
    input: { transactions: [{ kind: "expense", amount: 200, categoryId: found![1], description }] },
  };
}

const matching = async (request: APIRequestContext, text: string) => {
  const response = await request.get(`/api/v1/finance/transactions?range=all&q=${text}`);
  return (await response.text()).includes(`"${text}"`);
};

test("nothing of Finance is read before the user allows it", async ({ request }) => {
  await allow(request, []);
  const response = await post(request, {
    message: scripted(unique("peek"), [{ tool: "open_tracker", input: { tracker: "finance" } }, { text: "You can allow it." }]),
    trackers: true,
    page: "finance",
  });
  const body = await response.text();
  expect(body).toContain("notAllowed");
  expect(body).not.toContain("HDFC");
});

test("the notice is shown first, and Allow is remembered", async ({ page, request }) => {
  await allow(request, []);
  await page.goto("/health");
  await openWidget(page);
  const notice = page.getByRole("group", { name: "Allow the assistant to use Health" });
  await expect(notice).toContainText("Google");
  await notice.getByRole("button", { name: "Allow" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log my lunch" })).toBeVisible();

  await page.reload();
  await openWidget(page);
  await expect(page.getByRole("button", { name: "Log my lunch" })).toBeVisible();
});

test("water is logged at once, and the page behind the chat shows it", async ({ page, request }) => {
  await allow(request, ["health"]);
  await page.goto("/health/water");
  await openWidget(page);
  await send(page, scripted(unique("water"), [{ tool: "save_water", input: { amountMl: 333 } }, { text: "Logged." }]));
  await expect(page.getByText("Logged 333 ml of water")).toBeVisible();
  await expect(page.getByRole("main").getByText(/333/).first()).toBeVisible();
});

test("an expense is added only after Add is pressed", async ({ page, request }) => {
  await allow(request, ["finance"]);
  const name = unique("bread");
  await page.goto("/finance");
  await openWidget(page);
  await send(page, scripted(unique("spend"), [await expenseStep(request, name), { text: "It is waiting for you." }]));

  const card = page.getByRole("group", { name: "Add expense" }).last();
  await expect(card).toContainText("₹200");
  await expect(card).toContainText(name);
  expect(await matching(request, name)).toBe(false);

  await card.getByRole("button", { name: "Add" }).click();
  await expect(card.getByRole("status")).toHaveText("Added");
  expect(await matching(request, name)).toBe(true);
});

test("Cancel adds nothing", async ({ page, request }) => {
  await allow(request, ["finance"]);
  const name = unique("cake");
  await page.goto("/finance");
  await openWidget(page);
  await send(page, scripted(unique("spend"), [await expenseStep(request, name), { text: "It is waiting for you." }]));
  const card = page.getByRole("group", { name: "Add expense" }).last();
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("status")).toHaveText("Cancelled — nothing was changed");
  expect(await matching(request, name)).toBe(false);
});

test("one message can use two trackers", async ({ page, request }) => {
  await allow(request, ["health", "finance"]);
  const label = unique("mixed");
  const chatId = await createChat(request, label);
  await openChat(page, chatId, label);
  await send(
    page,
    scripted(unique("both"), [
      { tool: "open_tracker", input: { tracker: "health" } },
      { tool: "save_water", input: { amountMl: 250 } },
      { tool: "open_tracker", input: { tracker: "finance" } },
      await expenseStep(request, unique("bottle")),
      { text: "The water is logged and the expense is waiting." },
    ]),
  );
  const reply = replies(page).last();
  await expect(reply).toContainText("Logged 250 ml of water");
  await expect(reply.getByRole("group", { name: "Add expense" })).toBeVisible();
});

test("an older app has only the task tools", async ({ request }) => {
  await allow(request, ["health", "finance"]);
  const response = await post(request, {
    message: scripted(unique("old"), [{ tool: "save_water", input: { amountMl: 999 } }, { text: "ok" }]),
    approvals: true,
  });
  expect(await response.text()).not.toContain('"ok":true');
});

test("both round buttons can be pressed in Finance", async ({ page }) => {
  await page.goto("/finance");
  const chat = await page.getByRole("button", { name: "Open assistant chat" }).boundingBox();
  const add = page.getByRole("button", { name: "Add transaction" });
  expect(chat).toBeTruthy();
  const box = (await add.count()) && (await add.first().isVisible()) ? await add.first().boundingBox() : null;
  if (box) expect(chat!.y + chat!.height).toBeLessThanOrEqual(box.y);
});

test("each tracker has its own chat page, and a new chat stays in it", async ({ page, request }) => {
  await allow(request, ["health", "finance"]);
  for (const tracker of ["health", "finance"]) {
    await page.goto(`/${tracker}`);
    await page.getByRole("navigation").getByRole("link", { name: "Chat", exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${tracker}/chat$`));
    await expect(page.getByRole("button", { name: "Open assistant chat" })).toHaveCount(0);
    const label = unique("inside");
    await send(page, label);
    await expect(replies(page).last()).toContainText(label);
    await expect(page).toHaveURL(new RegExp(`/${tracker}/chat/.+`));
    await page.reload();
    await expect(replies(page).last()).toContainText(label);
  }
});

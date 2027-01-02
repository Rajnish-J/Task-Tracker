import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { executeTool } from "@/lib/ai/tools";
import { financeChange } from "@/lib/ai/tools/finance";
import { getFinanceAccountsForUser, getFinanceSettingsForUser } from "@/lib/finance/data";
import { createTransactionCore, deleteTransactionsCore, updateTransactionCore } from "@/lib/finance/mutations";
import { getBodyMetricsInRangeForUser, getHealthProfileForUser } from "@/lib/health/data";
import { addWaterCore, deleteWaterCore, saveBodyMetricCore, updateActivityCore } from "@/lib/health/mutations";

// The health and finance tools, with the database and the app's own write
// functions replaced: what reaches those functions is what is checked.

const state = vi.hoisted(() => ({ rows: [] as unknown[], categories: [] as unknown[], where: [] as unknown[] }));

vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/db", () => {
  const where = async (condition: unknown) => {
    state.where.push(condition);
    return state.rows;
  };
  return {
    db: {
      select: () => ({ from: () => ({ where, leftJoin: () => ({ where }) }) }),
      query: { financeCategories: { findMany: async () => state.categories } },
    },
  };
});
vi.mock("@/lib/health/data");
vi.mock("@/lib/health/mutations");
vi.mock("@/lib/finance/data");
vi.mock("@/lib/finance/mutations");
vi.mock("@/lib/security/cipher", () => ({
  userCipher: async () => ({
    openText: (_t: string, _c: string, _e: unknown, plain: unknown) => plain,
    openNumber: (_t: string, _c: string, _e: unknown, plain: unknown) => plain,
    openJson: (_t: string, _c: string, _e: unknown, plain: unknown) => plain,
  }),
}));

const id = (letter: string) => `c${letter.repeat(23)}`;
const today = "2027-01-02";
const zone = "Asia/Kolkata";
const run = (name: string, input: object) => executeTool(name, input, "user-1", today, zone);
const paramsOf = (condition: unknown) => new PgDialect().sqlToQuery(condition as SQL).params;

const account = { id: id("h"), name: "HDFC", type: "bank", archivedAt: null };
const food = { id: id("f"), name: "Food", kind: "expense", parentId: null, archivedAt: null };
const groceries = { ...food, id: id("g"), name: "Groceries", parentId: food.id };
const stored = {
  id: id("t"),
  kind: "expense",
  amountMinor: 25_000,
  occurredOn: "2026-12-30",
  occurredAt: null,
  accountId: account.id,
  toAccountId: null,
  categoryId: food.id,
  subcategoryId: groceries.id,
  description: "Milk",
};

beforeEach(() => {
  vi.clearAllMocks();
  state.rows = [];
  state.where = [];
  state.categories = [food, groceries];
  vi.mocked(getHealthProfileForUser).mockResolvedValue({ onboardingCompletedAt: new Date(), waterTargetMl: 2_500 } as never);
  vi.mocked(getFinanceSettingsForUser).mockResolvedValue({ setupCompletedAt: new Date(), defaultAccountId: account.id } as never);
  vi.mocked(getFinanceAccountsForUser).mockResolvedValue([account] as never);
  vi.mocked(createTransactionCore).mockResolvedValue({ id: id("n") } as never);
});

describe("health tools", () => {
  it("accept an entry at 2 a.m. in India, when it is still yesterday in UTC", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T20:30:00Z"), toFake: ["Date"] });
    vi.mocked(addWaterCore).mockResolvedValue({ id: id("w"), logDate: today, amountMl: 250, dayTotalMl: 250 } as never);
    const result = await run("save_water", { amountMl: 250, time: "01:45" });
    vi.useRealTimers();
    expect(result.isError).toBeFalsy();
    const [uid, values, loggedAt] = vi.mocked(addWaterCore).mock.calls[0];
    expect([uid, values.logDate, loggedAt?.toISOString()]).toEqual(["user-1", today, "2027-01-01T20:15:00.000Z"]);
  });

  it("keep the day's other measurements when only the weight is given", async () => {
    vi.mocked(getBodyMetricsInRangeForUser).mockResolvedValue({
      metrics: [{ id: id("m"), logDate: today, weightKg: 71, bodyFatPct: 20, waistCm: 80, chestCm: null, hipCm: null, notes: "After gym" }],
    } as never);
    vi.mocked(saveBodyMetricCore).mockResolvedValue({ metric: { id: id("m"), weightKg: 70 }, deltaKg: -1 } as never);
    expect((await run("log_weight", { weightKg: 70, waistCm: null, clear: ["notes"] })).isError).toBeFalsy();
    const values = vi.mocked(saveBodyMetricCore).mock.calls[0][1];
    expect(values).toMatchObject({ weightKg: 70, bodyFatPct: 20, waistCm: 80 });
    expect(values.notes ?? null).toBeNull();
  });

  it("look for an entry among the user's own, and change nothing if it is not there", async () => {
    const activity = await run("save_activity", { activityId: id("x"), steps: 5_000 });
    const drink = await run("delete_health_entry", { entryType: "drink", id: id("x") });
    expect([activity.isError, drink.isError]).toEqual([true, true]);
    for (const condition of state.where) expect(paramsOf(condition)).toEqual([id("x"), "user-1"]);
    expect(updateActivityCore).not.toHaveBeenCalled();
    expect(deleteWaterCore).not.toHaveBeenCalled();
  });

  it("point to the setup when it is not done", async () => {
    vi.mocked(getHealthProfileForUser).mockResolvedValue(null as never);
    expect(await run("save_water", { amountMl: 250 })).toMatchObject({
      isError: true,
      content: expect.stringContaining("/health/onboarding"),
    });
  });
});

describe("finance tools", () => {
  const prepare = (name: string, input: object) => financeChange(name, input, { uid: "user-1", today, timeZone: zone });

  it("describe a new expense without adding it", async () => {
    const change = await prepare("add_transactions", {
      transactions: [{ kind: "expense", amount: 200, categoryId: groceries.id, description: "Bread" }],
    });
    expect(change.title).toBe("Add expense");
    expect(change.detail).toMatch(/₹200.*Food › Groceries · HDFC.*Jan 2, 2027.*Bread/);
    expect(createTransactionCore).not.toHaveBeenCalled();
    await change.run();
    // Rupees in, paise stored, and the subcategory filed under its parent.
    expect(createTransactionCore).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ amountMinor: 20_000, categoryId: food.id, subcategoryId: groceries.id }),
    );
  });

  it("change only what was asked, and show it as before and after", async () => {
    state.rows = [stored];
    const change = await prepare("update_transaction", { transactionId: stored.id, amount: 300, description: null });
    expect(change.detail).toBe("Amount: ₹250 → ₹300");
    await change.run();
    expect(updateTransactionCore).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        amountMinor: 30_000,
        occurredOn: "2026-12-30",
        categoryId: food.id,
        subcategoryId: groceries.id,
        description: "Milk",
      }),
    );
  });

  it("refuse another user's transaction, account and category", async () => {
    const edit = await run("update_transaction", { transactionId: id("x"), amount: 1 });
    const remove = await run("delete_finance_item", { itemType: "transactions", ids: [id("x")] });
    const add = (fields: object) =>
      run("add_transactions", { transactions: [{ kind: "expense", amount: 1, categoryId: food.id, ...fields }] });
    const results = [edit, remove, await add({ accountId: id("x") }), await add({ categoryId: id("x") })];
    expect(results.map((result) => result.isError)).toEqual([true, true, true, true]);
    for (const condition of state.where) expect(paramsOf(condition)).toContain("user-1");
    for (const write of [updateTransactionCore, deleteTransactionsCore, createTransactionCore]) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("say which ones were added when a later one fails", async () => {
    vi.mocked(createTransactionCore).mockResolvedValueOnce({ id: id("n") } as never).mockRejectedValueOnce(new Error("lost"));
    const expense = { kind: "expense", amount: 5, categoryId: food.id };
    expect(await run("add_transactions", { transactions: [expense, expense] })).toMatchObject({
      isError: true,
      changed: true,
      content: expect.stringContaining("Only the first 1 of 2"),
    });
  });

  it("never log what an unexpected error quotes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createTransactionCore).mockRejectedValue(new Error("value 987654 rejected"));
    const result = await run("add_transactions", { transactions: [{ kind: "expense", amount: 5, categoryId: food.id }] });
    expect(JSON.stringify([log.mock.calls, result])).not.toContain("987654");
    log.mockRestore();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// AND-HAPI-08. The health API's guarantees live in three places: the routes
// (who is the user? which timezone is "now"?), the mutation cores (does the row
// belong to the user?) and the undo tokens (are they bound to the user and
// short-lived?). The cores need a database, so they are stubbed here to answer
// the way they do for a row that isn't the caller's: "not_found". What these
// tests pin down is that the routes pass the *session's* user to them, map the
// answer to a 404 and never let a body or query choose another user.
const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: (a: unknown) => getSession(a) } } }));
vi.mock("@/lib/db", () => ({ db: { query: {} } }));

const core = vi.hoisted(() => {
  const gone = (what: string) => async () => {
    const { HealthValidationError } = await import("@/lib/health/errors");
    throw new HealthValidationError("not_found", `That ${what} no longer exists.`);
  };
  return {
    deleteMealLogCore: vi.fn(gone("meal")),
    updateMealLogCore: vi.fn(gone("meal")),
    updateFoodEntryCore: vi.fn(gone("entry")),
    deleteFoodEntryCore: vi.fn(gone("entry")),
    deleteWaterCore: vi.fn(gone("entry")),
    deleteActivityCore: vi.fn(gone("entry")),
    deleteBodyMetricCore: vi.fn(gone("weigh-in")),
    deleteCustomFoodCore: vi.fn(gone("food")),
    addWaterCore: vi.fn(async () => ({ id: "w1", amountMl: 250, warning: false })),
    addActivityCore: vi.fn(async () => ({ id: "a1" })),
    saveBodyMetricCore: vi.fn(async () => ({ metric: { id: "m1" }, deltaKg: null, currentWeightKg: 70 })),
    restoreFoodEntryCore: vi.fn(async () => ({ mealLogId: "m1" })),
    restoreWaterCore: vi.fn(async () => ({ restored: true })),
    restoreActivityCore: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/health/mutations", async (importOriginal) => ({ ...(await importOriginal<object>()), ...core }));

const loaders = vi.hoisted(() => ({
  getMealForEditForUser: vi.fn(async () => null),
  getFoodDetailForUser: vi.fn(async () => null),
}));
vi.mock("@/lib/health/data", async (importOriginal) => ({ ...(await importOriginal<object>()), ...loaders }));

import { POST as restoreActivity } from "@/app/api/v1/health/activity/restore/route";
import { POST as addActivity } from "@/app/api/v1/health/activity/route";
import { DELETE as deleteActivity } from "@/app/api/v1/health/activity/[id]/route";
import { DELETE as deleteEntry, PATCH as patchEntry } from "@/app/api/v1/health/entries/[id]/route";
import { POST as restoreEntry } from "@/app/api/v1/health/entries/restore/route";
import { DELETE as deleteFood, GET as getFood } from "@/app/api/v1/health/foods/[id]/route";
import { DELETE as deleteMeal, GET as getMeal } from "@/app/api/v1/health/meals/[id]/route";
import { DELETE as deleteWater } from "@/app/api/v1/health/water/[id]/route";
import { POST as restoreWater } from "@/app/api/v1/health/water/restore/route";
import { POST as addWater } from "@/app/api/v1/health/water/route";
import { POST as saveWeight } from "@/app/api/v1/health/weight/route";
import { DELETE as deleteWeight } from "@/app/api/v1/health/weight/[id]/route";
import { GET as getDashboard } from "@/app/api/v1/health/dashboard/route";
import { NUTRIENT_KEYS } from "@/lib/health/nutrients";
import {
  createUndoToken,
  createWaterUndoToken,
  type DeletedEntrySnapshot,
  UNDO_TOKEN_TTL_MS,
  undoSecret,
} from "@/lib/health/undo-token";

type Handler = (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;

const USER = { user: { id: "u1", email: "a@b.c", name: "A", image: null } };
// A well-formed id (lowercase letters and digits) that isn't this user's.
const FOREIGN = "cm8foreignrow0001";

function call(handler: Handler, method: string, path: string, opts: { id?: string; body?: unknown; tz?: string } = {}) {
  return handler(
    new Request(`http://x/api/v1/health/${path}`, {
      method,
      headers: { "content-type": "application/json", ...(opts.tz ? { "x-timezone": opts.tz } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
    { params: Promise.resolve<Record<string, string>>(opts.id ? { id: opts.id } : {}) },
  );
}

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret";
  getSession.mockReset();
  getSession.mockResolvedValue(USER);
  for (const fn of [...Object.values(core), ...Object.values(loaders)]) fn.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("no session", () => {
  const routes: [string, Handler, string, string, string?][] = [
    ["dashboard", getDashboard, "GET", "dashboard"],
    ["add water", addWater, "POST", "water"],
    ["delete meal", deleteMeal, "DELETE", "meals/x", FOREIGN],
    ["restore entry", restoreEntry, "POST", "entries/restore"],
  ];
  it.each(routes)("%s answers 401", async (_name, handler, method, path, id) => {
    getSession.mockResolvedValue(null);
    const res = await call(handler, method, path, { id, body: method === "POST" ? {} : undefined });
    expect(res.status).toBe(401);
    expect(Object.values(core).every((fn) => fn.mock.calls.length === 0)).toBe(true);
  });
});

describe("another user's ids answer not found", () => {
  it.each([
    ["meal", () => call(getMeal, "GET", "meals/x", { id: FOREIGN })],
    ["food", () => call(getFood, "GET", "foods/x", { id: FOREIGN })],
    ["meal delete", () => call(deleteMeal, "DELETE", "meals/x", { id: FOREIGN })],
    ["entry delete", () => call(deleteEntry, "DELETE", "entries/x", { id: FOREIGN })],
    ["water delete", () => call(deleteWater, "DELETE", "water/x", { id: FOREIGN })],
    ["activity delete", () => call(deleteActivity, "DELETE", "activity/x", { id: FOREIGN })],
    ["weigh-in delete", () => call(deleteWeight, "DELETE", "weight/x", { id: FOREIGN })],
    ["food delete", () => call(deleteFood, "DELETE", "foods/x", { id: FOREIGN })],
    ["entry edit", () => call(patchEntry, "PATCH", "entries/x", { id: FOREIGN, body: { quantity: 2, unit: "g", mealType: "lunch" } })],
  ])("%s", async (_name, run) => {
    const res = await run();
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("not_found");
  });

  it("asks the core as the session's user, never one the body names", async () => {
    await call(deleteMeal, "DELETE", "meals/x", { id: FOREIGN, body: { userId: "someone-else" } });
    expect(core.deleteMealLogCore).toHaveBeenCalledWith("u1", FOREIGN);
  });

  it("a malformed id is not found, not a 500", async () => {
    for (const handler of [deleteMeal, deleteWater, deleteActivity, deleteWeight, deleteFood] as Handler[]) {
      expect((await call(handler, "DELETE", "x/x", { id: "not a valid id!" })).status).toBe(404);
    }
    expect((await call(getMeal, "GET", "meals/x", { id: "../etc" })).status).toBe(404);
  });
});

describe("the no-future-time rule follows the request's timezone", () => {
  // 2026-12-17 23:30 UTC is already Dec 18 13:30 in Kiritimati (UTC+14) and
  // still Dec 17 12:30 in Pago Pago (UTC-11).
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-17T23:30:00Z"));
  });

  const water = (tz: string, logDate: string, time: string) =>
    call(addWater, "POST", "water", { tz, body: { amountMl: 250, logDate, time } });

  it("accepts a time that has passed where the user is", async () => {
    expect((await water("Pacific/Kiritimati", "2026-12-18", "13:00")).status).toBe(200);
    expect((await water("Pacific/Pago_Pago", "2026-12-17", "12:00")).status).toBe(200);
  });

  it("refuses a time that hasn't happened where the user is", async () => {
    for (const [tz, date, time] of [
      ["Pacific/Kiritimati", "2026-12-18", "15:00"],
      ["Pacific/Pago_Pago", "2026-12-17", "13:00"],
    ]) {
      const res = await water(tz, date, time);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.code).toBe("invalid");
      expect(json.fieldErrors.time).toBe("That time hasn't happened yet.");
    }
    expect(core.addWaterCore).toHaveBeenCalledTimes(0);
  });

  it("refuses a day that hasn't started where the user is", async () => {
    // Dec 18 is today in Kiritimati but tomorrow in Pago Pago.
    expect((await water("Pacific/Kiritimati", "2026-12-18", "01:00")).status).toBe(200);
    expect((await water("Pacific/Pago_Pago", "2026-12-18", "01:00")).status).toBe(400);
  });

  it("applies to activity and weigh-ins too", async () => {
    const activity = await call(addActivity, "POST", "activity", {
      tz: "Pacific/Pago_Pago",
      body: { type: "walking", logDate: "2026-12-17", time: "13:00", steps: 1000 },
    });
    expect(activity.status).toBe(400);
    const weight = await call(saveWeight, "POST", "weight", {
      tz: "Pacific/Pago_Pago",
      body: { logDate: "2026-12-17", time: "13:00", weightKg: 70 },
    });
    expect(weight.status).toBe(400);
    expect(core.addActivityCore).not.toHaveBeenCalled();
    expect(core.saveBodyMetricCore).not.toHaveBeenCalled();
  });
});

describe("undo tokens", () => {
  const entry = {
    id: "e1",
    foodItemId: null,
    foodName: "Rice",
    brand: null,
    quantity: 100,
    unit: "g",
    quantityInBase: 100,
    createdAt: "2026-12-17T10:00:00.000Z",
    ...Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, 1])),
  } as unknown as DeletedEntrySnapshot;
  const meal = { id: "m1", logDate: "2026-12-17", mealType: "lunch", notes: null } as const;
  const water = { id: "w1", logDate: "2026-12-17", amountMl: 250, loggedAt: "2026-12-17T10:00:00.000Z", createdAt: "2026-12-17T10:00:00.000Z" };

  it("restores an entry for the user it was issued to", async () => {
    const token = createUndoToken({ userId: "u1", entry, meal }, undoSecret());
    const res = await call(restoreEntry, "POST", "entries/restore", { body: { undoToken: token } });
    expect(res.status).toBe(200);
    expect(core.restoreFoodEntryCore).toHaveBeenCalledTimes(1);
  });

  it("refuses a token issued to another user", async () => {
    const token = createUndoToken({ userId: "u2", entry, meal }, undoSecret());
    const res = await call(restoreEntry, "POST", "entries/restore", { body: { undoToken: token } });
    expect(res.status).toBe(400);
    expect(core.restoreFoodEntryCore).not.toHaveBeenCalled();
  });

  it("refuses a token after it expires", async () => {
    const token = createUndoToken({ userId: "u1", entry, meal }, undoSecret(), Date.now() - UNDO_TOKEN_TTL_MS - 1000);
    const res = await call(restoreEntry, "POST", "entries/restore", { body: { undoToken: token } });
    expect(res.status).toBe(400);
    expect(core.restoreFoodEntryCore).not.toHaveBeenCalled();
  });

  it("refuses a tampered or garbage token", async () => {
    const token = createUndoToken({ userId: "u1", entry, meal }, undoSecret());
    const [body, sig] = token.split(".");
    for (const bad of [`${body}.${sig.slice(0, -2)}xx`, `${body}x.${sig}`, "nonsense", ""]) {
      const res = await call(restoreEntry, "POST", "entries/restore", { body: { undoToken: bad } });
      expect(res.status).toBe(400);
    }
    expect(core.restoreFoodEntryCore).not.toHaveBeenCalled();
  });

  it("keeps each kind of token to its own endpoint", async () => {
    const waterToken = createWaterUndoToken({ userId: "u1", water }, undoSecret());
    expect((await call(restoreEntry, "POST", "entries/restore", { body: { undoToken: waterToken } })).status).toBe(400);
    expect((await call(restoreActivity, "POST", "activity/restore", { body: { undoToken: waterToken } })).status).toBe(400);
    expect((await call(restoreWater, "POST", "water/restore", { body: { undoToken: waterToken } })).status).toBe(200);
    expect(core.restoreFoodEntryCore).not.toHaveBeenCalled();
    expect(core.restoreActivityCore).not.toHaveBeenCalled();
  });
});

describe("a failing core never leaks its error", () => {
  it("answers unknown errors generically", async () => {
    core.deleteWaterCore.mockRejectedValueOnce(new Error('relation "water_log" does not exist'));
    const res = await call(deleteWater, "DELETE", "water/x", { id: FOREIGN });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("water_log");
  });
});

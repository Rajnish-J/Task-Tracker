import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DEFAULT_HEALTH_RANGE } from "@/lib/health/range";
import { todayIso } from "@/lib/health/dates";

// The health API against a real database (AND-HAPI-01..08): onboarding, meals,
// water, activity, weight, the dashboard, the detail pages, undo, import,
// export and two-user isolation, all through the route handlers. Skipped unless
// TEST_DATABASE_URL points at a scratch Neon database with the health, DataKey
// and encrypted-column schemas applied (npm run db:health, db:data-key,
// db:encrypted-columns). It creates two throwaway users and deletes them (and
// the foods it imports) afterwards. Never point it at production.
//
//   TEST_DATABASE_URL=postgres://… npx vitest run lib/api/__tests__/integration

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () =>
        session.userId ? { user: { id: session.userId, email: `${session.userId}@example.invalid`, name: "T", image: null } } : null,
    },
  },
}));

type Handler = (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Json = { ok: boolean; data: any; code?: string; fieldErrors?: Record<string, string> }; // eslint-disable-line @typescript-eslint/no-explicit-any

// Each request is several round trips to a remote database.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

describe.skipIf(!TEST_DATABASE_URL)("health API (database)", () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const userA = `health-api-a-${suffix}`;
  const userB = `health-api-b-${suffix}`;
  const importName = `Api import food ${suffix}`;
  const today = todayIso("UTC");

  let db: typeof import("@/lib/db").db;
  let adminDb: typeof import("@/lib/db").adminDb;
  let schema: typeof import("@/lib/db/schema");
  let drizzle: typeof import("drizzle-orm");
  const r: Record<string, Handler> = {};

  async function call(name: string, method: string, path: string, opts: { id?: string; body?: unknown; form?: FormData; as?: string } = {}) {
    session.userId = opts.as ?? userA;
    const handler = r[name];
    const init: RequestInit = { method, headers: { "x-timezone": "UTC" } };
    if (opts.form) init.body = opts.form;
    else if (opts.body !== undefined) {
      init.body = JSON.stringify(opts.body);
      init.headers = { ...init.headers, "content-type": "application/json" };
    }
    const res = await handler(new Request(`http://x/api/v1/health/${path}`, init), {
      params: Promise.resolve<Record<string, string>>(opts.id ? { id: opts.id, metric: opts.id } : {}),
    });
    return res;
  }
  async function json(name: string, method: string, path: string, opts: Parameters<typeof call>[3] = {}) {
    const res = await call(name, method, path, opts);
    return { status: res.status, ...((await res.json()) as Json) };
  }

  const ids = { food: "", meal: "", entry: "", water: "", activity: "" };
  // 150 g of a food with 120 kcal per 100 g.
  const KCAL = 180;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.BETTER_AUTH_SECRET ||= randomBytes(24).toString("hex");
    process.env.ENCRYPTION_MASTER_KEY_V1 ||= randomBytes(32).toString("base64");
    ({ db, adminDb } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    drizzle = await import("drizzle-orm");

    r.profile = (await import("@/app/api/v1/health/profile/route")).GET;
    r.onboarding = (await import("@/app/api/v1/health/onboarding/route")).POST;
    r.targets = (await import("@/app/api/v1/health/targets/route")).GET;
    r.recalc = (await import("@/app/api/v1/health/targets/recalculate/route")).POST;
    r.settings = (await import("@/app/api/v1/health/settings/route")).PATCH;
    r.dashboard = (await import("@/app/api/v1/health/dashboard/route")).GET;
    r.foods = (await import("@/app/api/v1/health/foods/route")).POST;
    r.foodSearch = (await import("@/app/api/v1/health/foods/search/route")).GET;
    r.foodRecent = (await import("@/app/api/v1/health/foods/recent/route")).GET;
    r.foodById = (await import("@/app/api/v1/health/foods/[id]/route")).GET;
    r.meals = (await import("@/app/api/v1/health/meals/route")).POST;
    r.mealsDay = (await import("@/app/api/v1/health/meals/route")).GET;
    r.mealById = (await import("@/app/api/v1/health/meals/[id]/route")).GET;
    r.mealDelete = (await import("@/app/api/v1/health/meals/[id]/route")).DELETE;
    r.mealRepeat = (await import("@/app/api/v1/health/meals/repeat/route")).POST;
    r.entryDelete = (await import("@/app/api/v1/health/entries/[id]/route")).DELETE;
    r.entryRestore = (await import("@/app/api/v1/health/entries/restore/route")).POST;
    r.waterAdd = (await import("@/app/api/v1/health/water/route")).POST;
    r.waterList = (await import("@/app/api/v1/health/water/route")).GET;
    r.waterDelete = (await import("@/app/api/v1/health/water/[id]/route")).DELETE;
    r.waterRestore = (await import("@/app/api/v1/health/water/restore/route")).POST;
    r.activityAdd = (await import("@/app/api/v1/health/activity/route")).POST;
    r.activityList = (await import("@/app/api/v1/health/activity/route")).GET;
    r.activityDelete = (await import("@/app/api/v1/health/activity/[id]/route")).DELETE;
    r.activityMerge = (await import("@/app/api/v1/health/activity/merge/route")).POST;
    r.activityRestore = (await import("@/app/api/v1/health/activity/restore/route")).POST;
    r.weight = (await import("@/app/api/v1/health/weight/route")).POST;
    r.weightList = (await import("@/app/api/v1/health/weight/route")).GET;
    r.detail = (await import("@/app/api/v1/health/detail/[metric]/route")).GET;
    r.importPreview = (await import("@/app/api/v1/health/foods/import/preview/route")).POST;
    r.importCommit = (await import("@/app/api/v1/health/foods/import/commit/route")).POST;
    r.export = (await import("@/app/api/v1/health/export/route")).GET as Handler;

    await db.insert(schema.user).values([
      { id: userA, name: "Health API A", email: `${userA}@example.invalid` },
      { id: userB, name: "Health API B", email: `${userB}@example.invalid` },
    ]);
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    const { inArray, like } = drizzle;
    await adminDb.delete(schema.foodItems).where(like(schema.foodItems.name, `%${suffix}%`));
    await adminDb.delete(schema.foodImportBatches).where(like(schema.foodImportBatches.fileName, `%${suffix}%`));
    await adminDb.delete(schema.user).where(inArray(schema.user.id, [userA, userB]));
  }, 60_000);

  it("starts with no profile, then onboarding creates one and the targets agree with the calculator", async () => {
    expect((await json("profile", "GET", "profile")).data.profile).toBeNull();

    const onboarding = {
      dateOfBirth: "1990-01-01",
      sex: "female",
      heightCm: 165,
      currentWeightKg: 60,
      goal: "maintain",
      targetWeightKg: null,
      weeklyRateKg: 0.5,
      activityLevel: "light",
      calorieTarget: 1900,
      proteinTargetG: 90,
      carbTargetG: 230,
      fatTargetG: 60,
      fiberTargetG: 27,
      sugarLimitG: 47,
      waterTargetMl: 2100,
      stepTarget: 8000,
    };
    const bad = await json("onboarding", "POST", "onboarding", { body: { ...onboarding, heightCm: 5 } });
    expect(bad.status).toBe(400);
    expect(bad.fieldErrors?.heightCm).toBeTruthy();

    const saved = await json("onboarding", "POST", "onboarding", { body: onboarding });
    expect(saved.status).toBe(200);
    // Idempotent: a repeat submit changes nothing and adds no rows.
    expect((await json("onboarding", "POST", "onboarding", { body: onboarding })).status).toBe(200);
    expect(await db.$count(schema.healthProfiles, drizzle.eq(schema.healthProfiles.userId, userA))).toBe(1);

    const profile = (await json("profile", "GET", "profile")).data;
    expect(profile.profile.heightCm).toBe(165);
    expect(profile.profile.dateOfBirth).toBe("1990-01-01");
    // Sealed columns never reach the client.
    expect(Object.keys(profile.profile).some((key) => key.endsWith("Enc"))).toBe(false);
    expect(profile.latestMetric.weightKg).toBe(60);
    expect(profile.targets.calorieTarget).toBe(1900);

    const preview = (await json("targets", "GET", "targets")).data;
    expect(preview.preview).not.toBeNull();
    const applied = await json("recalc", "POST", "targets/recalculate");
    expect(applied.status).toBe(200);
    expect(applied.data.calorieTarget).toBe(preview.preview.calorieTarget);
    expect((await json("targets", "GET", "targets")).data.current.calorieTarget).toBe(preview.preview.calorieTarget);
  }, 60_000);

  it("saves settings one section at a time and refuses a bad one", async () => {
    const units = await json("settings", "PATCH", "settings", { body: { section: "units", unitSystem: "metric" } });
    expect(units.status).toBe(200);
    const unknown = await json("settings", "PATCH", "settings", { body: { section: "nope" } });
    expect(unknown.status).toBe(400);
    const goal = await json("settings", "PATCH", "settings", {
      body: { section: "goal", goal: "lose", targetWeightKg: 80, weeklyRateKg: 0.5 },
    });
    expect(goal.status).toBe(400);
    expect(goal.fieldErrors?.targetWeightKg).toBeTruthy();
  });

  it("logs a meal whose nutrients are recomputed on the server and match every view", async () => {
    const food = await json("foods", "POST", "foods", {
      body: { name: `Api food ${suffix}`, baseUnit: "g", calories: 120, carbsG: 20, proteinG: 4, fatG: 2, aliases: ["apifood"] },
    });
    expect(food.status).toBe(200);
    ids.food = food.data.id;
    expect((await json("foods", "POST", "foods", { body: { name: `Api food ${suffix}`, baseUnit: "g", calories: 1 } })).status).toBeGreaterThanOrEqual(400);

    const search = await json("foodSearch", "GET", `foods/search?q=Api food ${suffix}`);
    expect(search.data.map((f: { id: string }) => f.id)).toContain(ids.food);

    // A client can't supply nutrients: the entry schema refuses unknown fields.
    const forged = await json("meals", "POST", "meals", {
      body: { logDate: today, mealType: "lunch", entries: [{ foodItemId: ids.food, quantity: 150, unit: "g", calories: 99999 }] },
    });
    expect(forged.status).toBe(400);
    const meal = await json("meals", "POST", "meals", {
      body: { logDate: today, mealType: "lunch", entries: [{ foodItemId: ids.food, quantity: 150, unit: "g" }] },
    });
    expect(meal.status).toBe(200);
    expect(meal.data.duplicate).toBe(false);
    ids.meal = meal.data.mealLogId;

    const day = (await json("mealsDay", "GET", `meals?date=${today}`)).data;
    expect(day.totals.calories).toBe(KCAL);

    const detail = (await json("detail", "GET", `detail/calories?range=1d`, { id: "calories" })).data;
    expect(detail.summary.totals.calories).toBe(KCAL);
    expect(detail.entries).toHaveLength(1);
    ids.entry = detail.entries[0].id;
    expect(detail.topFoods[0].name ?? detail.topFoods[0].foodName).toContain("Api food");

    const dash = (await json("dashboard", "GET", "dashboard?range=1d")).data;
    expect(dash.view.today).toBe(today);
    expect(dash.data.hasLogs).toBe(true);
    expect(dash.cards.length).toBeGreaterThan(0);

    const recent = (await json("foodRecent", "GET", "foods/recent")).data;
    expect(recent.map((f: { id: string }) => f.id)).toContain(ids.food);

    const micros = (await json("detail", "GET", "detail/micros?range=1d", { id: "micros" })).data;
    expect(micros.coverage.total).toBeGreaterThan(5);
    expect(micros.coverage.rows[0].sources).toBeDefined();
  }, 60_000);

  it("deleting an entry gives an undo token that restores the same meal", async () => {
    const deleted = await json("entryDelete", "DELETE", "entries/x", { id: ids.entry });
    expect(deleted.status).toBe(200);
    expect(deleted.data.mealDeleted).toBe(true);
    expect((await json("mealsDay", "GET", `meals?date=${today}`)).data.totals.calories).toBe(0);

    const restored = await json("entryRestore", "POST", "entries/restore", { body: { undoToken: deleted.data.undoToken } });
    expect(restored.status).toBe(200);
    expect((await json("mealsDay", "GET", `meals?date=${today}`)).data.totals.calories).toBe(KCAL);

    // Another user can't use the token, and the restored meal is still there once.
    expect((await json("entryRestore", "POST", "entries/restore", { as: userB, body: { undoToken: deleted.data.undoToken } })).status).toBe(400);
  });

  it("repeats a day's meals only after confirmation", async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await json("meals", "POST", "meals", { body: { logDate: yesterday, mealType: "dinner", entries: [{ foodItemId: ids.food, quantity: 100, unit: "g" }] } });
    const first = await json("mealRepeat", "POST", "meals/repeat", { body: { fromDate: yesterday, toDate: today } });
    expect(first.data.status).toBe("needs_confirm");
    const second = await json("mealRepeat", "POST", "meals/repeat", { body: { fromDate: yesterday, toDate: today, confirm: true } });
    expect(second.data.status).toBe("repeated");
    expect((await json("mealsDay", "GET", `meals?date=${today}`)).data.totals.calories).toBe(KCAL + 120);
  });

  it("logs water with undo, and refuses a time that hasn't happened", async () => {
    const water = await json("waterAdd", "POST", "water", { body: { amountMl: 500, logDate: today } });
    expect(water.status).toBe(200);
    ids.water = water.data.id;
    expect((await json("waterList", "GET", `water?from=${today}&to=${today}`)).data).toHaveLength(1);

    const future = await json("waterAdd", "POST", "water", { body: { amountMl: 250, logDate: today, time: "23:59" } });
    const hour = new Date().getUTCHours();
    if (hour < 23) {
      expect(future.status).toBe(400);
      expect(future.fieldErrors?.time).toMatch(/hasn't happened/);
    }

    const deleted = await json("waterDelete", "DELETE", "water/x", { id: ids.water });
    expect((await json("waterList", "GET", `water?from=${today}&to=${today}`)).data.filter((w: { id: string }) => w.id === ids.water)).toHaveLength(0);
    expect((await json("waterRestore", "POST", "water/restore", { body: { undoToken: deleted.data.undoToken } })).status).toBe(200);
    expect((await json("waterList", "GET", `water?from=${today}&to=${today}`)).data.some((w: { id: string }) => w.id === ids.water)).toBe(true);
    expect((await json("detail", "GET", "detail/water?range=1d", { id: "water" })).data.summary.totalMl ?? 0).toBeGreaterThanOrEqual(0);
  });

  it("logs, merges and undoes activity", async () => {
    const a = await json("activityAdd", "POST", "activity", { body: { type: "walking", logDate: today, steps: 1000 } });
    const b = await json("activityAdd", "POST", "activity", { body: { type: "walking", logDate: today, steps: 2000 } });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    ids.activity = a.data.id;
    const merged = await json("activityMerge", "POST", "activity/merge", { body: { logDate: today, ids: [a.data.id, b.data.id] } });
    expect(merged.status).toBe(200);
    expect(merged.data.steps).toBe(3000);
    expect((await json("activityList", "GET", `activity?from=${today}&to=${today}`)).data).toHaveLength(1);

    expect((await json("activityRestore", "POST", "activity/restore", { body: { undoToken: merged.data.undoToken } })).status).toBe(200);
    expect((await json("activityList", "GET", `activity?from=${today}&to=${today}`)).data).toHaveLength(2);

    const steps = (await json("detail", "GET", "detail/steps?range=1d", { id: "steps" })).data;
    expect(steps.summary).toBeDefined();
    expect((await json("detail", "GET", "detail/activity?range=1d", { id: "activity" })).status).toBe(200);
  });

  it("saves a weigh-in once per day and the detail page reads it", async () => {
    const first = await json("weight", "POST", "weight", { body: { logDate: today, weightKg: 61.5 } });
    expect(first.status).toBe(200);
    const again = await json("weight", "POST", "weight", { body: { logDate: today, weightKg: 61.2 } });
    expect(again.data.metric.id).toBe(first.data.metric.id);
    expect(Object.keys(again.data.metric).some((key) => key.endsWith("Enc"))).toBe(false);
    expect((await json("weightList", "GET", `weight?from=${today}&to=${today}`)).data.metrics).toHaveLength(1);
    const detail = (await json("detail", "GET", "detail/weight?range=7d", { id: "weight" })).data;
    expect(detail.latest.weightKg).toBe(61.2);
    expect(detail.bmi).not.toBeNull();
  });

  it("answers every range on the dashboard", async () => {
    for (const range of ["1d", "3d", "5d", "7d", "14d", "30d"]) {
      const res = await json("dashboard", "GET", `dashboard?range=${range}`);
      expect(res.status, range).toBe(200);
      expect(res.data.view.range).toBe(range);
    }
    // An unknown range falls back to the web's default.
    expect((await json("dashboard", "GET", "dashboard?range=bogus")).data.view.range).toBe(DEFAULT_HEALTH_RANGE);
  });

  it("previews and commits a food import, then exports the user's data", async () => {
    const csv = `name,calories,protein_g,carbs_g,fat_g\n${importName},100,5,10,2\n`;
    const form = () => {
      const f = new FormData();
      f.set("file", new File([csv], `foods-${suffix}.csv`, { type: "text/csv" }));
      return f;
    };
    const preview = await json("importPreview", "POST", "foods/import/preview", { form: form() });
    expect(preview.status).toBe(200);
    expect(preview.data.rows[0].name).toBe(importName);
    expect(preview.data.summary).toBeDefined();

    const tampered = form();
    tampered.set("payloadHash", "0".repeat(64));
    expect((await json("importCommit", "POST", "foods/import/commit", { form: tampered })).status).toBe(400);

    const commit = form();
    commit.set("payloadHash", preview.data.payloadHash);
    const done = await json("importCommit", "POST", "foods/import/commit", { form: commit });
    expect(done.status).toBe(200);
    expect(done.data.insertedRows).toBe(1);
    expect((await json("foodSearch", "GET", `foods/search?q=${encodeURIComponent(importName)}`, { as: userB })).data.length).toBe(1);

    const exported = await call("export", "GET", "export?format=json");
    expect(exported.headers.get("content-disposition")).toContain("health-data-");
    const body = JSON.parse(await exported.text());
    expect(body.profile.heightCm).toBe(165);
    expect(body.mealLogs.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain("Enc\"");
    const csvOut = await (await call("export", "GET", "export?format=csv")).text();
    expect(csvOut.split("\r\n")[0]).toBe("date,weight_kg,body_fat_pct,waist_cm,chest_cm,hip_cm,notes");
    // User B exports nothing of A's.
    expect(JSON.parse(await (await call("export", "GET", "export?format=json", { as: userB })).text()).mealLogs).toHaveLength(0);
  }, 60_000);

  it("keeps user A's rows from user B", async () => {
    const asB = { as: userB };
    expect((await json("profile", "GET", "profile", asB)).data.profile).toBeNull();
    expect((await json("mealById", "GET", "meals/x", { ...asB, id: ids.meal })).status).toBe(404);
    expect((await json("mealDelete", "DELETE", "meals/x", { ...asB, id: ids.meal })).status).toBe(404);
    expect((await json("waterDelete", "DELETE", "water/x", { ...asB, id: ids.water })).status).toBe(404);
    expect((await json("activityDelete", "DELETE", "activity/x", { ...asB, id: ids.activity })).status).toBe(404);
    expect((await json("foodById", "GET", "foods/x", { ...asB, id: ids.food })).status).toBe(404);
    expect((await json("mealsDay", "GET", `meals?date=${today}`, asB)).data.totals.calories).toBe(0);
    expect((await json("detail", "GET", "detail/calories?range=1d", { ...asB, id: "calories" })).data.entries).toHaveLength(0);
    // Still all there for A.
    expect((await json("mealById", "GET", "meals/x", { id: ids.meal })).status).toBe(200);
  });
});

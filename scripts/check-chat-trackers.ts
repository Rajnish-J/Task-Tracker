// Runs each of the assistant's 29 health and finance tools against a live
// database (chat spec 10), the way a reply does: a change that waits gets its
// card, and runs only when the card is answered. Nothing is sent to an AI.
// Works inside two temporary users whose rows cascade away; they are deleted in
// `finally`.
//
// Run with:  npm run db:chat-trackers   (after npm run db:chat-approval-args)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { createApproval, decideApproval, describeChange, findApproval } from "@/lib/ai/approvals";
import { TRACKER_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { executeTool } from "@/lib/ai/tools";
import { db } from "@/lib/db";
import { chatApprovals, conversations, user } from "@/lib/db/schema";
import { completeFinanceSetupCore } from "@/lib/finance/mutations";
import { completeSetupSchema } from "@/lib/finance/schemas";
import { addDaysIso, todayIso } from "@/lib/health/dates";
import { saveOnboardingCore } from "@/lib/health/mutations";
import { saveOnboardingSchema } from "@/lib/health/validation";

const ZONE = "Asia/Kolkata";
const TODAY = todayIso(ZONE);
const MONTH = TODAY.slice(0, 7);

let failures = 0;
const worked = new Set<string>();

function report(ok: boolean, label: string, detail?: unknown) {
  if (!ok) failures += 1;
  const shown = ok || detail === undefined ? "" : ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}`;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${shown}`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each tool's own JSON
type Json = any;

// What the model is given back; `{ error }` when the tool refused.
async function call(uid: string, name: string, input: object = {}): Promise<Json> {
  const result = await executeTool(name, input, uid, TODAY, ZONE);
  if (result.isError) return { error: result.content };
  worked.add(name);
  return JSON.parse(result.content);
}

// Asks for a change that waits. `answer` presses a button on its card.
async function ask(uid: string, chat: string, name: string, input: object) {
  const held = await describeChange(name, input, { uid, today: TODAY, timeZone: ZONE });
  if (!held) throw new Error(`${name} does not wait`);
  if ("error" in held) return { error: held.error.content, title: "", detail: "", answer: async () => null };
  const view = await createApproval(uid, chat, name, input, held.about, ZONE, TODAY);
  return {
    error: undefined,
    title: view.title,
    detail: view.detail,
    answer: async (decision: "approve" | "cancel" = "approve") => {
      const row = await findApproval(uid, view.id);
      const outcome = row ? await decideApproval(uid, row, decision) : null;
      if (decision === "approve" && outcome?.approval.status === "approved") worked.add(name);
      return outcome;
    },
  };
}

// Asks, confirms, and says whether it worked.
async function confirm(uid: string, chat: string, name: string, input: object) {
  const card = await ask(uid, chat, name, input);
  const outcome = await card.answer();
  const ok = outcome?.approval.status === "approved";
  return { ok, said: card.error ?? `${card.title} | ${card.detail} | ${outcome?.text}` };
}

async function checkHealth(uid: string, other: string, chat: string) {
  const early = await call(uid, "save_water", { amountMl: 250 });
  report(/health\/onboarding/.test(early.error), "health: says setup comes first", early);
  for (const id of [uid, other]) {
    await saveOnboardingCore(
      id,
      saveOnboardingSchema(TODAY).parse({
        dateOfBirth: "1995-05-05", sex: "male", heightCm: 175, currentWeightKg: 72, goal: "maintain",
        targetWeightKg: null, weeklyRateKg: 0.5, activityLevel: "moderate", calorieTarget: 2200,
        proteinTargetG: 120, carbTargetG: 250, fatTargetG: 70, fiberTargetG: 30, sugarLimitG: 40,
        waterTargetMl: 2500, stepTarget: 8000,
      }),
      TODAY,
    );
  }

  const name = `Zzchat ${createId().slice(0, 8)}`;
  const own = await call(uid, "save_custom_food", {
    name, category: "grain", calories: 100, proteinG: 5, carbsG: 15, fatG: 2, servingLabel: "1 bowl", servingAmount: 200,
  });
  report(Boolean(own.foodItemId), "save_custom_food: creates a food", own);
  const edited = await call(uid, "save_custom_food", { foodItemId: own.foodItemId, calories: 120 });
  report(edited.caloriesPer100 === 120, "save_custom_food: edits it", edited);
  const found = await call(uid, "find_foods", { query: name });
  const hit = found.foods?.find((food: Json) => food.foodItemId === own.foodItemId);
  report(hit?.calories === 120 && hit?.proteinG === 5 && Boolean(hit?.piece), "find_foods: finds it, other values kept", found);

  const vague = await call(uid, "log_meal", { mealType: "lunch", entries: [{ foodItemId: own.foodItemId, quantity: 2 }] });
  report(/unit/.test(vague.error), "log_meal: asks for a missing unit instead of guessing", vague);
  const meal = await call(uid, "log_meal", {
    mealType: "lunch",
    entries: [{ foodItemId: own.foodItemId, quantity: 2, unit: "piece" }, { name: "Mystery sweet", calories: 150 }],
  });
  report(meal.foods === 2 && meal.mealCalories === 630, "log_meal: 2 bowls and a stated 150 kcal make 630", meal);

  const day = await call(uid, "get_health_day");
  const entry = day.meals?.[0]?.entries.find((item: Json) => item.food.startsWith(name));
  report(day.eaten?.calories === 630 && Boolean(entry), "get_health_day: shows the meal and its total", day);
  const less = await call(uid, "update_food_entry", { entryId: entry?.entryId, quantity: 1 });
  const after = await call(uid, "get_health_day");
  report(less.unit === "piece" && after.eaten?.calories === 390, "update_food_entry: changes only the amount", { less, after });
  const foreign = await call(other, "update_food_entry", { entryId: entry?.entryId, quantity: 9 });
  report(Boolean(foreign.error), "update_food_entry: refuses another user's entry", foreign);

  const yesterday = addDaysIso(TODAY, -1);
  const earlier = addDaysIso(TODAY, -2);
  await call(uid, "log_meal", { mealType: "dinner", date: earlier, entries: [{ name: "Thali", calories: 200 }, { foodItemId: own.foodItemId, quantity: 50, unit: "g" }] });
  const copied = await call(uid, "repeat_meals", { fromDate: earlier, toDate: yesterday });
  report(copied.meals === 1, "repeat_meals: copies a day", copied);
  const again = await call(uid, "repeat_meals", { fromDate: earlier, toDate: yesterday });
  report(/already has/.test(again.error), "repeat_meals: asks before adding to a day with meals", again);

  const water = await call(uid, "save_water", { amountMl: 250 });
  const corrected = await call(uid, "save_water", { waterId: water.waterId, amountMl: 300 });
  report(corrected.dayTotalMl === 300 && corrected.targetMl === 2500, "save_water: logs a drink and corrects it", corrected);

  const walk = await call(uid, "save_activity", { type: "walking", steps: 6000, notes: "Park" });
  const longer = await call(uid, "save_activity", { activityId: walk.activityId, steps: 6500 });
  const moved = (await call(uid, "get_health_day")).activities?.[0];
  report(longer.steps === 6500 && moved?.notes === "Park", "save_activity: logs steps, and an edit keeps the note", { longer, moved });

  await call(uid, "log_weight", { weightKg: 71.5, waistCm: 82 });
  await call(uid, "log_weight", { weightKg: 71.4 });
  const weights = await call(uid, "get_weight_history");
  const weighIn = weights.weighIns?.find((item: Json) => item.date === TODAY);
  report(weighIn?.weightKg === 71.4 && weighIn?.waistCm === 82, "log_weight, get_weight_history: a new weight keeps the waist", weights);

  const target = await call(uid, "update_health_targets", { waterTargetMl: 3000 });
  const targets = (await call(uid, "get_health_day")).targets;
  report(
    target.changed?.waterTargetMl?.to === 3000 && targets?.waterTargetMl === 3000 && targets?.calorieTarget === 2200,
    "update_health_targets: changes one target only",
    { target, targets },
  );
  const summary = await call(uid, "get_health_report", { range: "7d" });
  report(summary.hasLogs === true && summary.totals?.calories === 910, "get_health_report: totals the three days", summary);

  const kept = await ask(uid, chat, "delete_health_entry", { entryType: "drink", id: water.waterId });
  await kept.answer("cancel");
  report((await call(uid, "get_health_day")).waterMl === 300, "delete_health_entry: Cancel deletes nothing", kept.title);
  const theirs = await ask(other, chat, "delete_health_entry", { entryType: "drink", id: water.waterId });
  report(Boolean(theirs.error), "delete_health_entry: refuses another user's entry", theirs);
  for (const [entryType, id] of [
    ["drink", water.waterId],
    ["food_entry", entry?.entryId],
    ["meal", meal.mealId],
    ["activity", walk.activityId],
    ["weigh_in", weighIn?.weighInId],
  ]) {
    const gone = await confirm(uid, chat, "delete_health_entry", { entryType, id });
    report(gone.ok, `delete_health_entry: deletes a ${entryType}`, gone.said);
  }
  const empty = await call(uid, "get_health_day");
  report(!empty.meals?.length && !empty.waterMl && !empty.steps && !empty.weighIn, "the day is empty afterwards", empty);
}

async function checkFinance(uid: string, other: string, chat: string) {
  const early = await call(uid, "get_accounts");
  report(/finance\/setup/.test(early.error), "finance: says setup comes first", early);
  for (const id of [uid, other]) {
    await completeFinanceSetupCore(
      id,
      completeSetupSchema.parse({
        mode: "fresh",
        accounts: [{ name: "HDFC", type: "bank", openingBalance: "10000", openingDate: addDaysIso(TODAY, -400) }],
      }),
    );
  }
  const balances = async () => {
    const { accounts } = await call(uid, "get_accounts");
    return Object.fromEntries(accounts.map((account: Json) => [account.name, account]));
  };
  const bank = (await balances()).HDFC;
  report(bank?.balance === "₹10,000.00" || bank?.balance === "₹10,000", "get_accounts: shows the opening balance", bank);
  // Shown with a minus sign, not a hyphen.
  const rupees = (text: string) => Number(text.replace("−", "-").replace(/[^\d.-]/g, ""));

  const wallet = await confirm(uid, chat, "save_account", { name: "Wallet", type: "wallet", openingBalance: 0 });
  const walletId = (await balances()).Wallet?.accountId;
  report(wallet.ok && Boolean(walletId), "save_account: adds an account", wallet.said);
  const renamed = await confirm(uid, chat, "save_account", { accountId: walletId, name: "Purse" });
  report(renamed.ok && Boolean((await balances()).Purse), "save_account: renames it", renamed.said);
  const twin = await ask(uid, chat, "save_account", { name: "hdfc" });
  report(Boolean(twin.error), "save_account: no card for a name already used", twin);

  const label = `Zz${createId().slice(0, 6)}`;
  const category = async (name: string) =>
    (await db.query.financeCategories.findMany({ where: (c, { eq }) => eq(c.userId, uid) })).find((c) => c.name === name)?.id;
  const made = await confirm(uid, chat, "save_category", { kind: "expense", name: label, icon: "🍕" });
  const first = await category(label);
  const sub = await confirm(uid, chat, "save_category", { parentId: first, name: `${label} sub` });
  const second = await confirm(uid, chat, "save_category", { kind: "expense", name: `${label} b` });
  const subId = await category(`${label} sub`);
  const secondId = await category(`${label} b`);
  report(made.ok && sub.ok && second.ok && Boolean(first && subId && secondId), "save_category: adds categories and a subcategory", [made.said, sub.said]);
  const rename = await confirm(uid, chat, "save_category", { categoryId: secondId, name: `${label} c` });
  report(rename.ok && Boolean(await category(`${label} c`)), "save_category: renames one", rename.said);

  const transactions = [
    { kind: "expense", amount: 200.5, categoryId: subId, description: `${label} lunch` },
    { kind: "expense", amount: 300, categoryId: first, description: `${label} dinner` },
    { kind: "transfer", amount: 1000, toAccountId: walletId },
  ];
  const card = await ask(uid, chat, "add_transactions", { transactions });
  const none = await call(uid, "find_transactions", { text: label });
  report(!card.error && none.total === 0, "add_transactions: adds nothing before the button", card.error ?? none);
  const [stored] = await db.select().from(chatApprovals).where(eq(chatApprovals.tool, "add_transactions")).then((rows) => rows.filter((row) => row.conversationId === chat));
  report(Boolean(stored?.argsEnc) && !JSON.stringify(stored).includes(label), "its stored request is encrypted");
  const both = await Promise.all([card.answer(), card.answer()]);
  const added = await call(uid, "find_transactions", { text: label });
  report(both.filter(Boolean).length === 1 && added.total === 2, "add_transactions: two presses add it once", { card, added });
  report(rupees(added.spent) === 500.5, "find_transactions: totals the matches", added);
  const now = await balances();
  report(rupees(now.HDFC.balance) === 8499.5 && rupees(now.Purse.balance) === 1000, "get_accounts: balances follow the expenses and transfer", now);
  const lunch = added.transactions.find((row: Json) => row.description.endsWith("lunch"));
  const dinner = added.transactions.find((row: Json) => row.description.endsWith("dinner"));
  report(lunch?.category === label && lunch?.subcategory === `${label} sub`, "a subcategory is filed under its category", lunch);
  const cancelled = await ask(uid, chat, "add_transactions", { transactions: [{ kind: "expense", amount: 1, description: `${label} no` }] });
  await cancelled.answer("cancel");
  report((await call(uid, "find_transactions", { text: label })).total === 2, "add_transactions: Cancel adds nothing");
  const future = await ask(uid, chat, "add_transactions", { transactions: [{ kind: "expense", amount: 5, date: addDaysIso(TODAY, 2) }] });
  report(Boolean(future.error), "add_transactions: no card for a day to come", future);

  const change = await confirm(uid, chat, "update_transaction", { transactionId: lunch?.id, amount: 250 });
  const changed = (await call(uid, "find_transactions", { text: `${label} lunch` })).transactions[0];
  report(
    change.ok && rupees(changed.amount) === 250 && changed.subcategory === `${label} sub`,
    "update_transaction: changes the amount and keeps the rest",
    [change.said, changed],
  );
  const foreign = await ask(other, chat, "update_transaction", { transactionId: lunch?.id, amount: 1 });
  report(Boolean(foreign.error), "update_transaction: refuses another user's", foreign);
  const move = await confirm(uid, chat, "recategorize_transactions", { transactionIds: [lunch?.id, dinner?.id], categoryId: secondId });
  const there = await call(uid, "find_transactions", { categoryId: secondId });
  report(move.ok && there.total === 2, "recategorize_transactions: moves both", [move.said, there]);

  const budget = await confirm(uid, chat, "set_budgets", { items: [{ categoryId: secondId, amount: 1000 }] });
  const monthly = await confirm(uid, chat, "set_budgets", { month: MONTH, items: [{ categoryId: secondId, amount: 500 }] });
  const row = (await call(uid, "get_budgets")).budgets.find((item: Json) => item.categoryId === secondId);
  report(budget.ok && monthly.ok && rupees(row?.budget) === 500 && rupees(row?.left) === -50, "set_budgets, get_budgets: this month's own budget, and ₹50 over", [monthly.said, row]);

  const overview = await call(uid, "get_finance_overview");
  report(rupees(overview.spent) === 550 && overview.budgets?.over?.length === 1, "get_finance_overview: spending and the budget that is over", overview);
  const month = await call(uid, "get_spending_report", { month: MONTH });
  const range = await call(uid, "get_spending_report", { range: "3m" });
  report(rupees(month.expense?.total) === 550 && rupees(range.expense?.total) === 550, "get_spending_report: a month and a range agree", { month, range });

  const rule = await confirm(uid, chat, "save_recurring_rule", {
    kind: "expense", amount: 119, categoryId: secondId, description: `${label} music`, dayOfMonth: 1, startMonth: MONTH, mode: "confirm",
  });
  const listed = await call(uid, "get_recurring");
  const ruleId = listed.rules?.[0]?.ruleId;
  report(rule.ok && listed.due?.length === 1, "save_recurring_rule, get_recurring: adds a rule, which is due", [rule.said, listed]);
  const dearer = await confirm(uid, chat, "save_recurring_rule", { ruleId, amount: 129 });
  report(dearer.ok && rupees((await call(uid, "get_recurring")).rules[0].amount) === 129, "save_recurring_rule: edits it", dearer.said);
  const posted = await confirm(uid, chat, "run_recurring", { ruleId, action: "post" });
  report(posted.ok && (await call(uid, "find_transactions", { text: `${label} music` })).total === 1, "run_recurring: posts what is due", posted.said);
  const twice = await ask(uid, chat, "run_recurring", { ruleId, action: "post" });
  report(Boolean(twice.error), "run_recurring: nothing left to post", twice);
  for (const [action, status] of [["pause", true], ["resume", false]] as const) {
    const done = await confirm(uid, chat, "run_recurring", { ruleId, action });
    const isPaused = (await call(uid, "get_recurring")).rules[0].status === "paused";
    report(done.ok && isPaused === status, `run_recurring: ${action}`, done.said);
  }
  const other2 = await confirm(uid, chat, "save_recurring_rule", {
    kind: "expense", amount: 50, categoryId: secondId, description: `${label} skip`, dayOfMonth: 1, startMonth: MONTH, mode: "confirm",
  });
  const skipId = (await call(uid, "get_recurring")).rules.find((item: Json) => item.name === `${label} skip`)?.ruleId;
  const skipped = await confirm(uid, chat, "run_recurring", { ruleId: skipId, action: "skip" });
  report(other2.ok && skipped.ok && !(await call(uid, "get_recurring")).due?.length, "run_recurring: skips what is due", skipped.said);

  const match = await confirm(uid, chat, "reconcile_account", { accountId: walletId, balance: 950.25 });
  report(match.ok && rupees((await balances()).Purse.balance) === 950.25, "reconcile_account: matches the real balance", match.said);

  const used = await ask(uid, chat, "delete_finance_item", { itemType: "category", ids: [secondId] });
  report(/used by/.test(used.error ?? ""), "delete_finance_item: no card for a category in use", used);
  const inUse = await ask(uid, chat, "delete_finance_item", { itemType: "account", ids: [walletId] });
  report(Boolean(inUse.error), "delete_finance_item: no card for an account in use", inUse);
  await confirm(uid, chat, "save_account", { name: "Spare", type: "cash", openingBalance: 0 });
  const spare = (await balances()).Spare?.accountId;
  for (const [itemType, ids, more] of [
    ["budget", [secondId], { month: MONTH }],
    ["budget", [secondId], { allMonths: true }],
    ["transactions", [lunch?.id, dinner?.id], {}],
    ["recurring_rule", [skipId], {}],
    ["category", [first], {}],
    ["account", [spare], {}],
  ] as const) {
    const gone = await confirm(uid, chat, "delete_finance_item", { itemType, ids, ...more });
    report(gone.ok, `delete_finance_item: deletes ${itemType}${"month" in more ? " for one month" : ""}`, gone.said);
  }
  report((await call(uid, "find_transactions", { text: label })).total === 1, "only the posted payment is left");
}

async function main() {
  const ids = [`chat-trackers-${createId()}`, `chat-trackers-other-${createId()}`];
  await db.insert(user).values(ids.map((id) => ({ id, name: "Chat tools check", email: `${id}@example.invalid` })));
  try {
    const chats = await db.insert(conversations).values([{ userId: ids[0] }, { userId: ids[0] }]).returning();
    // The two trackers share nothing, so they take their turns side by side.
    const ends = await Promise.allSettled([
      checkHealth(ids[0], ids[1], chats[0].id),
      checkFinance(ids[0], ids[1], chats[1].id),
    ]);
    for (const end of ends) if (end.status === "rejected") report(false, "stopped early", String(end.reason?.stack ?? end.reason));
    const all = [...TRACKER_TOOL_NAMES.health, ...TRACKER_TOOL_NAMES.finance];
    const missing = all.filter((name) => !worked.has(name));
    report(!missing.length, `${all.length - missing.length} of ${all.length} tools ran`, missing);
  } finally {
    for (const id of ids) await db.delete(user).where(eq(user.id, id));
  }
  const left = await db.select({ id: user.id }).from(user).where(eq(user.id, ids[0]));
  report(!left.length, "the temporary users are removed");
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

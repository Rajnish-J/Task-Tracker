import { apiGet } from "~/lib/api/client";
import type { RecurringPage, RuleRow } from "~/lib/finance/types";

import { at, type Reminder } from "./plan";

const LABEL: Record<string, string> = { income: "Recurring income", expense: "Payment", transfer: "Transfer" };

// Amounts are left out: notifications show on the lock screen.
const name = (rule: RuleRow) => rule.description || rule.categoryName || rule.toAccountName || rule.accountName;

// A reminder on each occurrence's due day. The server leaves out occurrences
// already posted or skipped and paused rules, so a resync cancels theirs.
export function paymentReminders({ rules, due, upcoming }: RecurringPage, time: string): Reminder[] {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  return [...due, ...upcoming].flatMap(({ ruleId, month, dueOn }) => {
    const rule = byId.get(ruleId);
    if (!rule || rule.status === "paused") return [];
    const action = rule.mode === "confirm" ? "Post or skip it." : "It will be posted automatically.";
    return [{
      id: `payments:${ruleId}:${month}`,
      kind: "payments" as const,
      at: at(dueOn, time),
      title: `${LABEL[rule.kind] ?? "Payment"} due today`,
      body: `${name(rule)} · ${action}`,
      data: { url: "/finance/recurring" },
    }];
  });
}

export const loadPaymentReminders = async (time: string) => paymentReminders(await apiGet<RecurringPage>("/finance/recurring"), time);

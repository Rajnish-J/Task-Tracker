import type { RecurringPage, RuleRow } from "~/lib/finance/types";
import { paymentReminders } from "~/lib/reminders/payments";
import { at } from "~/lib/reminders/plan";

const rule = (id: string, over: Partial<RuleRow>) =>
  ({ id, kind: "expense", mode: "confirm", status: "active", description: id, ...over }) as RuleRow;
const item = (ruleId: string, dueOn: string) => ({ ruleId, month: dueOn.slice(0, 7) as `${number}-${number}`, dueOn, rule: rule(ruleId, {}) });

describe("payment reminders", () => {
  it("reminds for due and upcoming occurrences, not paused rules", () => {
    const page = {
      rules: [rule("rent", {}), rule("sip", { mode: "auto" }), rule("gym", { status: "paused" })],
      due: [item("rent", "2026-11-10"), item("gym", "2026-11-10")],
      upcoming: [item("sip", "2026-11-15")],
    } as unknown as RecurringPage;
    const out = paymentReminders(page, "09:00");
    expect(out.map((r) => r.id)).toEqual(["payments:rent:2026-11", "payments:sip:2026-11"]);
    expect(out[0].at).toEqual(at("2026-11-10", "09:00"));
    expect(out[1].body).toMatch(/automatically/);
  });
});

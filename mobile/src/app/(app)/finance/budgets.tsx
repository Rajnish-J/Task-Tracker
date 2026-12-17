import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View, Pressable } from "react-native";

import { formatMonth } from "@/lib/finance/month";

import { MonthBar } from "~/components/finance/month-bar";
import { Card, Meter, money } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { Button, ErrorText } from "~/components/ui/form";
import { AmountField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost, apiPut } from "~/lib/api/client";
import { budgetCaption, budgetLevel, clearBody, setBody, validateBudget, validateClear, type BudgetScope } from "~/lib/finance/budgets";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { paiseToText } from "~/lib/ui/forms";
import type { CopyPlan } from "~/lib/finance/types";
import { useBudgets } from "~/lib/finance/use-budgets";
import { useTheme } from "~/theme/theme";

type Editing = { categoryId: string; name: string; amount: string; scope: BudgetScope; overridden: boolean; hasDefault: boolean };

// Budget vs actual for the selected month. A budget is a default for every month or an override for this one.
export default function Budgets() {
  const { colors, font } = useTheme();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const { month } = useFinanceMonth();
  const q = useBudgets(month);
  const [edit, setEdit] = useState<Editing | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance"] });
  const fail = (e: unknown, fallback: string) => {
    if (e instanceof ApiError) { setErrors(e.fieldErrors); toast({ message: e.message, tone: "error" }); } else toast({ message: fallback, tone: "error" });
  };

  if (q.isLoading) return <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}><MonthBar /><SkeletonRows /></ScrollView>;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const d = q.data;
  const totalBudget = d.rows.reduce((s, r) => s + r.budgetMinor, 0);
  const totalSpent = d.rows.reduce((s, r) => s + r.spentMinor, 0);

  const open = (categoryId: string, name: string, amountMinor: number | null, scope: BudgetScope, overridden = false, hasDefault = false) => {
    setErrors({});
    setEdit({ categoryId, name, amount: amountMinor === null ? "" : paiseToText(amountMinor), scope, overridden, hasDefault });
  };

  const save = async () => {
    if (!edit) return;
    const e = validateBudget(edit.categoryId, edit.amount, edit.scope, month);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await apiPost("/finance/budgets/set", setBody(edit.categoryId, edit.amount, edit.scope, month));
      await refresh();
      toast({ message: `${edit.name} budget saved` });
      setEdit(null);
    } catch (err) { fail(err, "Couldn't save the budget."); }
  };

  const clear = async (scope: BudgetScope) => {
    if (!edit) return;
    if (Object.keys(validateClear(edit.categoryId, scope, month)).length) return;
    try {
      await apiPost("/finance/budgets/clear", clearBody(edit.categoryId, scope, month));
      await refresh();
      toast({ message: scope === "month" ? "Back to the default budget" : "Budget removed" });
      setEdit(null);
    } catch (err) { fail(err, "Couldn't clear the budget."); }
  };

  const copyLast = async () => {
    try {
      const plan = await apiPut<CopyPlan>("/finance/budgets/copy", { month });
      if (!plan.toCreate.length && !plan.toOverwrite.length) return toast({ message: "Nothing to copy from last month" });
      const overwrite = plan.toOverwrite.length > 0;
      if (!(await confirm({ title: "Copy last month's budgets?", message: `${plan.toCreate.length} new${overwrite ? `, ${plan.toOverwrite.length} will be overwritten` : ""} as ${formatMonth(month)} overrides.`, confirmLabel: "Copy" }))) return;
      const r = await apiPost<{ created: number; overwritten: number }>("/finance/budgets/copy", { month, overwrite });
      await refresh();
      toast({ message: `Copied: ${r.created} created, ${r.overwritten} overwritten` });
    } catch (err) { fail(err, "Couldn't copy the budgets."); }
  };

  const promote = async () => {
    if (!(await confirm({ title: "Make this month's amounts the defaults?", message: "Every month without its own amount will use them.", confirmLabel: "Make defaults" }))) return;
    try {
      const r = await apiPost<{ promoted: number }>("/finance/budgets/defaults", { month });
      await refresh();
      toast({ message: `${r.promoted} budget${r.promoted === 1 ? "" : "s"} are now defaults` });
    } catch (err) { fail(err, "Couldn't change the defaults."); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void refresh()} />}>
      <MonthBar />
      <Card title="Budgets">
        <Text style={muted}>{money(totalSpent)} spent of {money(totalBudget)} budgeted</Text>
        {d.rows.length === 0 ? <Text style={muted}>No budgets yet. Set a monthly limit per category below.</Text> : d.rows.map((b) => {
          const level = budgetLevel(b.pct);
          const cap = budgetCaption(b.spentMinor, b.budgetMinor, b.remainingMinor);
          return (
            <Pressable key={b.categoryId} accessibilityRole="button" accessibilityLabel={`${b.name} budget, ${Math.round(b.pct)}%. Edit`} onPress={() => open(b.categoryId, b.name, b.budgetMinor, b.source === "override" ? "month" : "default", b.source === "override", b.defaultMinor !== null)} style={{ gap: 4, minHeight: 56 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{b.icon ? `${b.icon} ` : ""}{b.name}{b.source === "override" ? " · this month" : ""}</Text>
                <Text style={{ color: level === "over" ? colors.destructive : colors.mutedForeground, fontFamily: font.medium }}>{Math.round(b.pct)}%</Text>
              </View>
              <Meter pct={b.pct} tone={level} label={`${b.name} budget`} caption={cap.left} right={cap.right} />
            </Pressable>
          );
        })}
      </Card>

      {d.unbudgeted.length ? (
        <Card title="Spending without a budget">
          {d.unbudgeted.map((c) => (
            <Pressable key={c.categoryId} accessibilityRole="button" onPress={() => open(c.categoryId, c.name, c.suggestionMinor, "default")} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 48, alignItems: "center" }}>
              <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{c.icon ? `${c.icon} ` : ""}{c.name}</Text>
              <Text style={muted}>{money(c.spentMinor)} spent{c.suggestionMinor ? ` · suggest ${money(c.suggestionMinor)}` : ""}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      {d.others.length ? (
        <Card title="Other categories">
          {d.others.map((c) => (
            <Pressable key={c.categoryId} accessibilityRole="button" onPress={() => open(c.categoryId, c.name, c.suggestionMinor, "default")} style={{ minHeight: 48, justifyContent: "center" }}>
              <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{c.icon ? `${c.icon} ` : ""}{c.name} <Text style={muted}>Set budget</Text></Text>
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Button title="Copy last month's budgets" variant="outline" onPress={() => void copyLast()} />
      <Button title="Make this month's amounts the defaults" variant="outline" onPress={() => void promote()} />

      <BottomSheet visible={edit !== null} onClose={() => setEdit(null)} title={edit ? `${edit.name} budget` : undefined}>
        {edit ? (
          <>
            <AmountField label="Monthly amount" value={edit.amount} onChange={(v) => setEdit({ ...edit, amount: v })} error={errors.amount} />
            <Chips label="Applies to" value={edit.scope} options={[{ value: "default", label: "Every month" }, { value: "month", label: formatMonth(month) }]} onChange={(v) => v && setEdit({ ...edit, scope: v })} />
            <ErrorText>{errors.month ?? errors.categoryId}</ErrorText>
            <Button title="Save" onPress={() => void save()} />
            {edit.overridden ? <Button title="Use the default for this month" variant="outline" onPress={() => void clear("month")} /> : null}
            {edit.hasDefault || !edit.overridden ? <Button title="Remove budget" variant="outline" onPress={() => void clear("default")} /> : null}
          </>
        ) : null}
      </BottomSheet>
    </ScrollView>
  );
}

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text } from "react-native";

import { categoryChips, subcategoryChips } from "@/lib/finance/transaction-form";
import { RECURRING_KIND_LABELS, RECURRING_KIND_VALUES, RECURRING_MODE_LABELS } from "@/lib/finance/constants";

import { Chips } from "~/components/finance/pickers";
import { Section } from "~/components/ui/choice";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { AmountField, FormScroll, NumberField, SelectField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { emptyRule, monthOptions, RECURRING_MODE_VALUES, ruleBody, ruleFormFrom, validateRule, type RuleForm } from "~/lib/finance/recurring";
import type { FormData, RuleRow } from "~/lib/finance/types";
import { minorToInput } from "@/lib/finance/transaction-form";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";

// Add or edit a recurring rule (`rule` = the row as JSON; `suggestion` prefills from a suggestion).
export default function RecurringRule() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const { today } = useFinanceMonth();
  const params = useLocalSearchParams<{ rule?: string; suggestion?: string }>();
  const rule = useMemo<RuleRow | null>(() => { try { return params.rule ? (JSON.parse(params.rule) as RuleRow) : null; } catch { return null; } }, [params.rule]);
  const q = useQuery({ queryKey: ["finance", "form-data"], queryFn: () => apiGet<FormData>("/finance/transactions/form-data") });
  const [form, setForm] = useState<RuleForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const data = q.data;

  const base = (): RuleForm => {
    const blank = emptyRule(today, data.defaultAccountId ?? data.accounts[0]?.id ?? "");
    if (rule) return ruleFormFrom(rule);
    try {
      const s = params.suggestion ? JSON.parse(params.suggestion) as { kind: "income" | "expense"; description: string; accountId: string; categoryId: string; subcategoryId: string | null; amountMinor: number; dayOfMonth: number } : null;
      if (s) return { ...blank, kind: s.kind, description: s.description, accountId: s.accountId, categoryId: s.categoryId, subcategoryId: s.subcategoryId ?? "", amount: minorToInput(s.amountMinor), dayOfMonth: String(s.dayOfMonth) };
    } catch { /* ignore a bad suggestion */ }
    return blank;
  };
  const f = form ?? base();
  const set = (patch: Partial<RuleForm>) => { setForm({ ...f, ...patch }); setErrors({}); };
  const kind = f.kind === "transfer" ? null : f.kind;
  const cats = kind ? categoryChips(data.categories, kind, data.usage, rule?.categoryId) : [];
  const subs = f.categoryId ? subcategoryChips(data.categories, f.categoryId, rule?.subcategoryId) : [];
  const accounts = data.accounts.filter((a) => !a.archived || a.id === rule?.accountId || a.id === rule?.toAccountId).map((a) => ({ value: a.id, label: a.name }));
  const months = monthOptions(today);

  const save = async () => {
    const e = validateRule(f, today);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (rule) await apiPatch(`/finance/recurring/${rule.id}`, ruleBody(f)); else await apiPost("/finance/recurring", ruleBody(f));
      hapticSave();
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: rule ? "Recurring item saved" : "Recurring item added" });
      router.back();
    } catch (err) {
      if (err instanceof ApiError) { setErrors(err.fieldErrors); toast({ message: err.message, tone: "error" }); } else toast({ message: "Couldn't save.", tone: "error" });
    } finally { setBusy(false); }
  };

  return (
    <FormScroll>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{rule ? "Edit recurring item" : "Add recurring item"}</Text>
      <Chips label="Type" value={f.kind} options={RECURRING_KIND_VALUES.map((k) => ({ value: k, label: RECURRING_KIND_LABELS[k] }))} onChange={(v) => v && set({ kind: v, categoryId: "", subcategoryId: "" })} />
      <Section title="Details">
        <AmountField label="Amount" value={f.amount} onChange={(v) => set({ amount: v })} error={errors.amount} />
        <Chips label={f.kind === "transfer" ? "From" : "Account"} value={f.accountId} options={accounts} onChange={(v) => set({ accountId: v })} />
        <ErrorText>{errors.accountId}</ErrorText>
        {f.kind === "transfer" ? (
          <>
            <Chips label="To" value={f.toAccountId} options={accounts.filter((a) => a.value !== f.accountId)} onChange={(v) => set({ toAccountId: v })} />
            <ErrorText>{errors.toAccountId}</ErrorText>
          </>
        ) : (
          <>
            <Chips label="Category" value={f.categoryId} options={cats.map((c) => ({ value: c.id, label: `${c.icon ?? ""} ${c.name}`.trim() }))} onChange={(v) => set({ categoryId: v, subcategoryId: "" })} />
            <ErrorText>{errors.categoryId}</ErrorText>
            {subs.length ? <Chips label="Subcategory" allowNone value={f.subcategoryId} options={subs.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => set({ subcategoryId: v })} /> : null}
          </>
        )}
        <Field label="Description (optional)" value={f.description} autoCapitalize="sentences" onChangeText={(v) => set({ description: v })} error={errors.description} />
      </Section>
      <Section title="Schedule">
        <NumberField integer label="Day of month (1–31)" value={f.dayOfMonth} onChange={(v) => set({ dayOfMonth: v })} error={errors.dayOfMonth} />
        <SelectField label="Starts" value={f.startMonth} options={months} onChange={(v) => set({ startMonth: v })} error={errors.startMonth} />
        <SelectField label="Ends (optional)" value={f.endMonth || null} options={[{ value: "", label: "No end" }, ...months]} onChange={(v) => set({ endMonth: v })} error={errors.endMonth} placeholder="No end" />
        <Chips label="Posting" value={f.mode} options={RECURRING_MODE_VALUES.map((m) => ({ value: m, label: RECURRING_MODE_LABELS[m] }))} onChange={(v) => v && set({ mode: v })} />
      </Section>
      <Button title={rule ? "Save changes" : "Add"} busy={busy} onPress={() => void save()} />
    </FormScroll>
  );
}

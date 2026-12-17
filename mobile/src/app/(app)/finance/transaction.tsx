import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { carryForwardImpact, categoryChips, defaultOccurredOn, ENTRY_KINDS, impactMessage, pastMonthHint, savedToast, subcategoryChips, suggestDescriptions } from "@/lib/finance/transaction-form";
import { budgetWarningText, type BudgetWarning } from "@/lib/finance/budgets";

import { Chips } from "~/components/finance/pickers";
import { Section } from "~/components/ui/choice";
import { DateField } from "~/components/ui/date-field";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { AmountField, FormScroll } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { emptyForm, formBody, formFromRow, validateForm, type TxForm } from "~/lib/finance/transactions";
import type { DeleteResult, FormData, TransactionRow } from "~/lib/finance/types";
import { hapticSave } from "~/lib/ui/haptics";
import { textToPaise } from "~/lib/ui/forms";
import { useTheme } from "~/theme/theme";

const KIND_LABEL = { expense: "Expense", income: "Income", transfer: "Transfer" } as const;

// Add, edit (`row` = the row as JSON) or repeat (`row` + `repeat=1`): one form for all three.
export default function TransactionScreen() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const { today, month } = useFinanceMonth();
  const params = useLocalSearchParams<{ row?: string; repeat?: string; kind?: string }>();
  const original = useMemo<TransactionRow | null>(() => { try { return params.row ? (JSON.parse(params.row) as TransactionRow) : null; } catch { return null; } }, [params.row]);
  const editing = !!original && !params.repeat;
  const q = useQuery({ queryKey: ["finance", "form-data"], queryFn: () => apiGet<FormData>("/finance/transactions/form-data") });
  const [form, setForm] = useState<TxForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const data = q.data;
  const f: TxForm = form ?? (original
    ? formFromRow(original, params.repeat ? today : original.occurredOn)
    : { ...emptyForm(defaultOccurredOn(today, month), data.defaultAccountId ?? data.accounts[0]?.id ?? ""), kind: params.kind === "transfer" ? "transfer" : params.kind === "income" ? "income" : "expense" });
  const set = (patch: Partial<TxForm>) => { setForm({ ...f, ...patch }); setErrors({}); };

  const kind = f.kind === "transfer" ? null : f.kind;
  const cats = kind ? categoryChips(data.categories, kind, data.usage, original?.categoryId) : [];
  const subs = f.categoryId ? subcategoryChips(data.categories, f.categoryId, original?.subcategoryId) : [];
  const accounts = data.accounts.filter((a) => !a.archived || a.id === original?.accountId || a.id === original?.toAccountId).map((a) => ({ value: a.id, label: a.name }));
  const suggestions = suggestDescriptions(data.descriptions, f.categoryId || null, f.description);
  const hint = pastMonthHint(f.occurredOn, today);
  const impact = editing && original ? carryForwardImpact(
    { occurredOn: original.occurredOn, kind: original.kind, amountMinor: original.amountMinor },
    { occurredOn: f.occurredOn, kind: f.kind, amountMinor: textToPaise(f.amount) ?? original.amountMinor }, today,
  ) : null;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  const save = async () => {
    const e = validateForm(f, today);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r: { id?: string; budget?: BudgetWarning } = editing && original
        ? await apiPatch<{ id: string }>(`/finance/transactions/${original.id}`, formBody(f))
        : await apiPost<{ id: string; budget?: BudgetWarning }>("/finance/transactions", formBody(f));
      hapticSave();
      await qc.invalidateQueries({ queryKey: ["finance"] });
      const cat = data.categories.find((c) => c.id === f.categoryId)?.name ?? null;
      const sub = data.categories.find((c) => c.id === f.subcategoryId)?.name ?? null;
      const name = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? null;
      const warning = r.budget ? ` ${budgetWarningText(r.budget)}` : "";
      toast({ message: (editing ? "Saved. " : "") + savedToast(f.kind, textToPaise(f.amount) ?? 0, { category: cat, subcategory: sub, from: name(f.accountId), to: name(f.toAccountId) }) + warning });
      router.back();
    } catch (err) {
      if (err instanceof ApiError) { setErrors(err.fieldErrors); toast({ message: err.message, tone: "error" }); }
      else toast({ message: "Couldn't save. Please try again.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!original) return;
    setBusy(true);
    try {
      const r = await apiDelete<DeleteResult>(`/finance/transactions/${original.id}`);
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: "Transaction deleted", undo: { run: async () => { await apiPost("/finance/transactions/restore", { token: r.undoToken }); await qc.invalidateQueries({ queryKey: ["finance"] }); } } });
      router.back();
    } catch (err) {
      toast({ message: err instanceof ApiError ? err.message : "Couldn't delete.", tone: "error" });
      setBusy(false);
    }
  };

  return (
    <FormScroll>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{editing ? "Edit transaction" : params.repeat ? "Repeat transaction" : "Add transaction"}</Text>
      {original?.kind === "adjustment" ? <ErrorText>Balance adjustments are changed from the account&apos;s Reconcile.</ErrorText> : (
        <>
          <Chips label="Type" value={f.kind} options={ENTRY_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} onChange={(v) => v && set({ kind: v, categoryId: "", subcategoryId: "" })} />
          <Section title="Details">
            <AmountField label="Amount" value={f.amount} onChange={(v) => set({ amount: v })} error={errors.amount} />
            <DateField label="Date" value={f.occurredOn} onChange={(v) => set({ occurredOn: v })} max={today} error={errors.occurredOn} />
            {hint ? <Text style={muted}>{hint}</Text> : null}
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
            {suggestions.length && f.description ? (
              <Chips label="Suggestions" value="" options={suggestions.slice(0, 4).map((s) => ({ value: s, label: s }))} onChange={(v) => v && set({ description: v })} />
            ) : null}
          </Section>
          {impact ? <Text style={muted}>{impactMessage(impact)}</Text> : null}
          <View style={{ gap: 12 }}>
            <Button title={editing ? "Save changes" : "Add"} busy={busy} onPress={() => void save()} />
            {editing ? <Button title="Delete" variant="destructive" disabled={busy} onPress={() => void remove()} /> : null}
          </View>
        </>
      )}
    </FormScroll>
  );
}

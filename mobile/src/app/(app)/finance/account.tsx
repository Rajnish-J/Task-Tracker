import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { ACCOUNT_TYPE_OPTIONS } from "~/lib/finance/setup";
import { accountBody, accountFormFrom, emptyAccountForm, openingImpactText, reconcilePreview, validateAccount, validateMove, validateReconcile, type AccountForm } from "~/lib/finance/accounts";
import { formatDayMonth } from "@/lib/finance/month";

import { Card, money } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { Section } from "~/components/ui/choice";
import { DateField } from "~/components/ui/date-field";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { AmountField, FormScroll, SelectField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { useAccounts, useBalances } from "~/lib/finance/use-accounts";
import type { BalancesResponse, ReconcileResult } from "~/lib/finance/types";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";
import { FINANCE_LIMITS } from "@/lib/finance/constants";

// Add (no id) or open one account: edit, archive, move its transactions, reconcile, delete.
export default function AccountScreen() {
  const { colors, font } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const { today } = useFinanceMonth();
  const accounts = useAccounts();
  const balances = useBalances();
  const account = useMemo(() => accounts.data?.find((a) => a.id === id), [accounts.data, id]);
  const [form, setForm] = useState<AccountForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"move" | "reconcile" | null>(null);
  const [toId, setToId] = useState("");
  const [onDate, setOnDate] = useState(today);
  const [actual, setActual] = useState("");
  const [computed, setComputed] = useState<number | null>(null);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  if (accounts.isLoading || balances.isLoading) return <SkeletonRows />;
  if (accounts.isError || !accounts.data) return <ErrorState onRetry={() => void accounts.refetch()} />;
  if (id && !account) return <ErrorState message="That account no longer exists." onRetry={() => router.back()} />;
  const f = form ?? (account ? accountFormFrom(account) : emptyAccountForm());
  const set = (patch: Partial<AccountForm>) => { setForm({ ...f, ...patch }); setErrors({}); };
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance"] });
  const fail = (e: unknown, fallback: string) => {
    if (e instanceof ApiError) { setErrors(e.fieldErrors); toast({ message: Object.values(e.fieldErrors)[0] ?? e.message, tone: "error" }); }
    else toast({ message: fallback, tone: "error" });
  };
  const impact = openingImpactText(f, account);

  const save = async () => {
    const e = validateAccount(f, account);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (account) await apiPatch(`/finance/accounts/${account.id}`, accountBody(f, account));
      else await apiPost("/finance/accounts", accountBody(f));
      hapticSave();
      await refresh();
      toast({ message: account ? "Account saved" : "Account added" });
      router.back();
    } catch (err) { fail(err, "Couldn't save the account."); } finally { setBusy(false); }
  };

  const archive = async () => {
    if (!account) return;
    const un = !!account.archivedAt;
    if (!un && !(await confirm({ title: `Archive ${account.name}?`, message: "It leaves pickers and the Overview but keeps counting in every month and total, so no figure changes. You can unarchive it any time.", confirmLabel: "Archive" }))) return;
    try {
      if (un) await apiDelete(`/finance/accounts/${account.id}/archive`); else await apiPost(`/finance/accounts/${account.id}/archive`);
      await refresh();
      toast({ message: `${account.name} ${un ? "restored" : "archived"}` });
      router.back();
    } catch (err) { fail(err, "Couldn't change the account."); }
  };

  const remove = async () => {
    if (!account) return;
    if (!(await confirm({ title: `Delete ${account.name}?`, message: "Only an account nothing refers to can be deleted.", confirmLabel: "Delete", destructive: true }))) return;
    try {
      await apiDelete(`/finance/accounts/${account.id}`);
      await refresh();
      toast({ message: `${account.name} deleted` });
      router.back();
    } catch (err) { fail(err, "Couldn't delete the account."); }
  };

  const doMove = async () => {
    if (!account) return;
    const e = validateMove(account.id, toId);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await apiPost(`/finance/accounts/${account.id}/move`, { toId });
      await refresh();
      toast({ message: `Moved to ${accounts.data?.find((a) => a.id === toId)?.name ?? "the account"}` });
      setSheet(null);
    } catch (err) { fail(err, "Couldn't move the transactions."); }
  };

  const lookup = async (date: string) => {
    if (!account) return;
    try {
      const r = await apiGet<BalancesResponse>("/finance/balances", { asOf: date });
      setComputed(r.balances[account.id] ?? 0);
    } catch { setComputed(null); }
  };

  const doReconcile = async () => {
    if (!account) return;
    const v = validateReconcile(account.id, onDate, actual, today);
    setErrors(v.errors);
    if (Object.keys(v.errors).length || v.actualMinor === null) return;
    try {
      const r = await apiPost<ReconcileResult>(`/finance/accounts/${account.id}/reconcile`, { onDate, actualBalanceMinor: v.actualMinor });
      await refresh();
      toast({ message: r.transactionId ? `Adjusted by ${money(r.differenceMinor, { sign: true })}` : "Already matches, nothing to adjust" });
      setSheet(null); setActual("");
    } catch (err) { fail(err, "Couldn't reconcile."); }
  };

  const balance = account ? (balances.data?.balances[account.id] ?? 0) : 0;
  const others = (accounts.data ?? []).filter((a) => a.id !== account?.id && !a.archivedAt).map((a) => ({ value: a.id, label: a.name }));
  const previewDiff = computed !== null ? (() => { const m = validateReconcile(account?.id ?? "", onDate, actual, today); return m.actualMinor === null ? null : reconcilePreview(computed, m.actualMinor).difference; })() : null;

  return (
    <FormScroll>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{account ? account.name : "Add account"}</Text>
      {account ? (
        <Card>
          <Text style={muted}>Balance today{account.archivedAt ? " (archived)" : ""}</Text>
          <Text style={{ color: balance < 0 ? colors.destructive : colors.foreground, fontFamily: font.bold, fontSize: 28 }}>{money(balance)}</Text>
          <Text style={muted}>Opening {money(account.openingBalanceMinor)}{account.openingDate ? ` as of ${formatDayMonth(account.openingDate)}` : ""}</Text>
        </Card>
      ) : null}
      <Section title={account ? "Edit" : "Details"}>
        <Field label="Name" value={f.name} maxLength={FINANCE_LIMITS.maxNameLength} autoCapitalize="words" onChangeText={(v) => set({ name: v })} error={errors.name} />
        <SelectField label="Type" value={f.type} options={ACCOUNT_TYPE_OPTIONS} onChange={(v) => set({ type: v })} error={errors.type} />
        <AmountField label="Opening balance" value={f.openingBalance} onChange={(v) => set({ openingBalance: v })} error={errors.openingBalance} />
        <DateField label="Opening date (optional)" value={f.openingDate} onChange={(v) => set({ openingDate: v })} error={errors.openingDate} />
        {impact ? <Text style={muted}>{impact}</Text> : null}
        <Button title={account ? "Save changes" : "Add account"} busy={busy} onPress={() => void save()} />
      </Section>
      {account ? (
        <View style={{ gap: 12 }}>
          {!account.archivedAt ? <Button title="Reconcile balance" variant="outline" onPress={() => { setErrors({}); setSheet("reconcile"); void lookup(onDate); }} /> : null}
          <Button title="Move all transactions…" variant="outline" onPress={() => { setErrors({}); setSheet("move"); }} />
          <Button title={account.archivedAt ? "Unarchive" : "Archive"} variant="outline" onPress={() => void archive()} />
          <Button title="Delete account" variant="destructive" onPress={() => void remove()} />
        </View>
      ) : null}

      <BottomSheet visible={sheet === "move"} onClose={() => setSheet(null)} title="Move all transactions">
        <Text style={muted}>Every transaction of {account?.name} goes to the account you choose.</Text>
        <Chips label="Move to" value={toId} options={others} onChange={setToId} />
        <ErrorText>{errors.toId ?? errors.toAccountId}</ErrorText>
        <Button title="Move" onPress={() => void doMove()} />
      </BottomSheet>

      <BottomSheet visible={sheet === "reconcile"} onClose={() => setSheet(null)} title="Reconcile balance">
        <DateField label="On date" value={onDate} max={today} onChange={(v) => { setOnDate(v); void lookup(v); }} error={errors.onDate} />
        <Text style={muted}>Computed balance at the end of that day: {computed === null ? "…" : money(computed)}</Text>
        <AmountField label="Actual balance" value={actual} onChange={setActual} error={errors.actualBalanceMinor} />
        {previewDiff !== null ? <Text style={muted}>{previewDiff === 0 ? "Already matches." : `An adjustment of ${money(previewDiff, { sign: true })} will be posted.`}</Text> : null}
        <Button title="Reconcile" onPress={() => void doReconcile()} />
      </BottomSheet>
    </FormScroll>
  );
}

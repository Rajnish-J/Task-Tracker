import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { TRANSACTION_KIND_VALUES, type TransactionKind } from "@/lib/finance/constants";

import { MonthBar } from "~/components/finance/month-bar";
import { Chips } from "~/components/finance/pickers";
import { money } from "~/components/finance/parts";
import { TransactionRow } from "~/components/finance/transaction-row";
import { ChipGroup } from "~/components/ui/choice";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { ErrorState, SkeletonRows, EmptyState } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { ApiError, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { activeFilterCount, dayHeading, filterQuery, validateBulk, withDayHeaders, type TxFilters } from "~/lib/finance/transactions";
import type { DeleteResult, FormData, TransactionRow as Row, TransactionsPage } from "~/lib/finance/types";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";

const KIND_LABELS: Record<TransactionKind, string> = { expense: "Expense", income: "Income", transfer: "Transfer", adjustment: "Adjustment" };

export default function Transactions() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const { month } = useFinanceMonth();
  const [allTime, setAllTime] = useState(false);
  const [kinds, setKinds] = useState<TransactionKind[]>([]);
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<"filters" | "bulk" | null>(null);
  const [selected, setSelected] = useState<Row[]>([]);
  const [bulk, setBulk] = useState<{ categoryId: string; accountId: string }>({ categoryId: "", accountId: "" });
  const [bulkErrors, setBulkErrors] = useState<Record<string, string>>({});

  useEffect(() => { const t = setTimeout(() => setQ(text), 300); return () => clearTimeout(t); }, [text]);
  const filters: TxFilters = { month, allTime, kinds, accountIds, categoryIds, q };
  const query = filterQuery(filters);
  const list = useInfiniteQuery({
    queryKey: ["finance", "transactions", query],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiGet<TransactionsPage>("/finance/transactions", pageParam ? { ...query, cursor: pageParam } : query),
    getNextPageParam: (last) => last.nextCursor,
  });
  const form = useQuery({ queryKey: ["finance", "form-data"], queryFn: () => apiGet<FormData>("/finance/transactions/form-data") });

    const totals = list.data?.pages[0]?.totals;
  const items = useMemo(() => withDayHeaders((list.data?.pages ?? []).flatMap((p) => p.rows)), [list.data]);
  const selecting = selected.length > 0;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const count = activeFilterCount(filters);
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance"] });
  const toggle = (row: Row) => setSelected((s) => (s.some((r) => r.id === row.id) ? s.filter((r) => r.id !== row.id) : [...s, row]));

  const deleteSelected = async () => {
    const ids = selected.map((r) => r.id);
    try {
      const r = await apiPost<DeleteResult>("/finance/transactions/delete", { ids });
      setSelected([]);
      await refresh();
      toast({
        message: `${r.count} ${r.count === 1 ? "transaction" : "transactions"} deleted (${money(r.totalMinor)})`,
        undo: { run: async () => { await apiPost("/finance/transactions/restore", { token: r.undoToken }); await refresh(); } },
      });
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Couldn't delete.", tone: "error" });
    }
  };

  const applyBulk = async () => {
    const change = { ...(bulk.categoryId ? { categoryId: bulk.categoryId } : {}), ...(bulk.accountId ? { accountId: bulk.accountId } : {}) };
    const e = validateBulk(selected.map((r) => r.id), change);
    setBulkErrors(e);
    if (Object.keys(e).length) return;
    try {
      await apiPatch("/finance/transactions", { ids: selected.map((r) => r.id), ...change });
      hapticSave();
      toast({ message: `Updated ${selected.length} ${selected.length === 1 ? "transaction" : "transactions"}` });
      setSelected([]); setSheet(null); setBulk({ categoryId: "", accountId: "" });
      await refresh();
    } catch (err) {
      if (err instanceof ApiError) setBulkErrors(err.fieldErrors);
      toast({ message: err instanceof ApiError ? err.message : "Couldn't update.", tone: "error" });
    }
  };

  const accounts = (form.data?.accounts ?? []).map((a) => ({ value: a.id, label: a.name }));
  const categories = (form.data?.categories ?? []).filter((c) => c.parentId === null).map((c) => ({ value: c.id, label: `${c.icon ?? ""} ${c.name}`.trim() }));

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 12, gap: 8 }}>
        {selecting ? (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Text style={{ color: colors.foreground, fontFamily: font.bold, flex: 1 }}>{selected.length} selected</Text>
            {selected.length === 1 && selected[0].kind !== "adjustment" ? (
              <Button title="Repeat" variant="outline" onPress={() => { router.push({ pathname: "/finance/transaction", params: { row: JSON.stringify(selected[0]), repeat: "1" } }); setSelected([]); }} />
            ) : null}
            <Button title="Change" variant="outline" onPress={() => setSheet("bulk")} />
            <Button title="Delete" variant="destructive" onPress={() => void deleteSelected()} />
            <Button title="Cancel" variant="outline" onPress={() => setSelected([])} />
          </View>
        ) : (
          <>
            {allTime ? <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17, textAlign: "center" }}>All time</Text> : <MonthBar />}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Field label="Search" value={text} onChangeText={setText} placeholder="Description" maxLength={100} /></View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title={count ? `Filters (${count})` : "Filters"} variant="outline" onPress={() => setSheet("filters")} /></View>
              <View style={{ flex: 1 }}><Button title="Add" onPress={() => router.push("/finance/transaction")} /></View>
            </View>
          </>
        )}
        {totals ? <Text style={muted}>{totals.count} {totals.count === 1 ? "transaction" : "transactions"} · {money(totals.spentMinor)} spent · {money(totals.incomeMinor)} income</Text> : null}
      </View>

      {list.isLoading ? <SkeletonRows /> : list.isError ? <ErrorState onRetry={() => void list.refetch()} /> : (
        <FlashList
          data={items}
          keyExtractor={(i) => (i.type === "day" ? `d${i.date}` : i.row.id)}
          getItemType={(i) => i.type}
          onRefresh={() => void list.refetch()} refreshing={list.isRefetching && !list.isFetchingNextPage}
          onEndReached={() => { if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage(); }} onEndReachedThreshold={0.6}
          ListEmptyComponent={<EmptyState title={count ? "No matching transactions" : "No transactions"} hint={count ? "Try fewer filters." : "Add one with the Add button."} />}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24 }}
          renderItem={({ item }) => item.type === "day" ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 12, paddingBottom: 2 }}>
              <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontFamily: font.medium, fontSize: 13 }}>{dayHeading(item.date)}</Text>
              <Text style={muted}>{[item.incomeMinor ? `+${money(item.incomeMinor)}` : "", item.spentMinor ? `−${money(item.spentMinor)}` : ""].filter(Boolean).join("  ")}</Text>
            </View>
          ) : (
            <TransactionRow
              item={item.row} selected={selected.some((r) => r.id === item.row.id)}
              onLongPress={() => toggle(item.row)}
              onPress={() => selecting ? toggle(item.row) : item.row.kind === "adjustment" ? undefined : router.push({ pathname: "/finance/transaction", params: { row: JSON.stringify(item.row) } })}
            />
          )}
        />
      )}

      <BottomSheet visible={sheet === "filters"} onClose={() => setSheet(null)} title="Filters">
        <ChipGroup label="Type" values={kinds} options={TRANSACTION_KIND_VALUES.map((k) => ({ value: k, label: KIND_LABELS[k] }))} onChange={setKinds} />
        <ChipGroup label="Account" values={accountIds} options={accounts} onChange={setAccountIds} />
        <ChipGroup label="Category" values={categoryIds} options={categories} onChange={setCategoryIds} />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: allTime }} onPress={() => setAllTime(!allTime)} style={{ minHeight: 48, justifyContent: "center" }}>
          <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{allTime ? "☑" : "☐"} All time (ignore the month)</Text>
        </Pressable>
        <Button title="Clear filters" variant="outline" onPress={() => { setKinds([]); setAccountIds([]); setCategoryIds([]); setAllTime(false); setText(""); }} />
        <Button title="Done" onPress={() => setSheet(null)} />
      </BottomSheet>

      <BottomSheet visible={sheet === "bulk"} onClose={() => setSheet(null)} title={`Change ${selected.length} transactions`}>
        <Chips label="Category" allowNone value={bulk.categoryId} options={categories} onChange={(v) => setBulk({ ...bulk, categoryId: v })} />
        <Chips label="Account" allowNone value={bulk.accountId} options={accounts} onChange={(v) => setBulk({ ...bulk, accountId: v })} />
        <ErrorText>{Object.values(bulkErrors)[0]}</ErrorText>
        <Button title="Apply" onPress={() => void applyBulk()} />
      </BottomSheet>
    </View>
  );
}

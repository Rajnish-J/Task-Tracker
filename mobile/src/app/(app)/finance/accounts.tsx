import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { moveInOrder, totalOf } from "~/lib/finance/accounts";

import { Card, money } from "~/components/finance/parts";
import { Button } from "~/components/ui/form";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost } from "~/lib/api/client";
import { useAccounts, useBalances } from "~/lib/finance/use-accounts";
import { useTheme } from "~/theme/theme";

// Accounts in the user's order, with balances as of today. Archived ones are listed below; the total
// counts every account, so it equals the Overview's Remaining.
export default function Accounts() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const a = useAccounts();
  const b = useBalances();
  const [reordering, setReordering] = useState(false);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 };
  if (a.isLoading || b.isLoading) return <SkeletonRows />;
  if (a.isError || b.isError || !a.data || !b.data) return <ErrorState onRetry={() => { void a.refetch(); void b.refetch(); }} />;
  const active = a.data.filter((x) => !x.archivedAt);
  const archived = a.data.filter((x) => x.archivedAt);
  const balances = b.data.balances;

  const move = async (id: string, dir: -1 | 1) => {
    const ids = active.map((x) => x.id);
    const over = ids[ids.indexOf(id) + dir];
    if (!over) return;
    try {
      await apiPost("/finance/accounts/reorder", { orderedIds: [...moveInOrder(ids, id, over), ...archived.map((x) => x.id)] });
      await qc.invalidateQueries({ queryKey: ["finance", "accounts"] });
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Couldn't reorder.", tone: "error" });
    }
  };

  const row = (acc: (typeof active)[number], i: number, list: typeof active) => (
    <View key={acc.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${acc.name}, ${money(balances[acc.id] ?? 0)}`} onPress={() => router.push({ pathname: "/finance/account", params: { id: acc.id } })} style={{ flex: 1, minHeight: 48, justifyContent: "center" }}>
        <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium }}>{acc.icon ? `${acc.icon} ` : ""}{acc.name}{acc.archivedAt ? " (archived)" : ""}</Text>
        <Text style={muted}>{acc.type}</Text>
      </Pressable>
      <Text style={{ color: (balances[acc.id] ?? 0) < 0 ? colors.destructive : colors.foreground, fontFamily: font.bold }}>{money(balances[acc.id] ?? 0)}</Text>
      {reordering && !acc.archivedAt ? (
        <View style={{ flexDirection: "row" }}>
          {[-1, 1].map((d) => (
            <Pressable key={d} accessibilityRole="button" accessibilityLabel={`Move ${acc.name} ${d < 0 ? "up" : "down"}`} disabled={(d < 0 && i === 0) || (d > 0 && i === list.length - 1)} onPress={() => void move(acc.id, d as -1 | 1)} style={{ width: 44, height: 48, alignItems: "center", justifyContent: "center", opacity: (d < 0 && i === 0) || (d > 0 && i === list.length - 1) ? 0.3 : 1 }}>
              <Text style={{ color: colors.foreground, fontSize: 18 }}>{d < 0 ? "↑" : "↓"}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={a.isRefetching} onRefresh={() => void qc.invalidateQueries({ queryKey: ["finance"] })} />}>
      <Card>
        <Text style={muted}>Total across all accounts</Text>
        <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 28 }}>{money(totalOf(balances))}</Text>
      </Card>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Button title="Add account" onPress={() => router.push("/finance/account")} /></View>
        <View style={{ flex: 1 }}><Button title={reordering ? "Done" : "Reorder"} variant="outline" disabled={active.length < 2} onPress={() => setReordering(!reordering)} /></View>
      </View>
      <Card title="Accounts">{active.length ? active.map(row) : <Text style={muted}>No accounts yet.</Text>}</Card>
      {archived.length ? <Card title="Archived">{archived.map(row)}</Card> : null}
    </ScrollView>
  );
}

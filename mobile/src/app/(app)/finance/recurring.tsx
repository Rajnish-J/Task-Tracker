import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";

import { formatDayMonth, formatMonth } from "@/lib/finance/month";

import { Card, money } from "~/components/finance/parts";
import { Button, ErrorText } from "~/components/ui/form";
import { AmountField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiPost } from "~/lib/api/client";
import { dueTotal, scheduleLabel, validateOccurrence } from "~/lib/finance/recurring";
import type { DueRecurringItem, RuleRow } from "~/lib/finance/types";
import { useRecurring } from "~/lib/finance/use-budgets";
import { hapticSave } from "~/lib/ui/haptics";
import { textToPaise } from "~/lib/ui/forms";
import { useTheme } from "~/theme/theme";

const label = (r: Pick<RuleRow, "description" | "categoryName" | "toAccountName" | "kind">) =>
  r.description ?? r.categoryName ?? (r.kind === "transfer" ? `Transfer to ${r.toAccountName ?? "account"}` : "Recurring");

// Recurring rules, what is due (post or skip, amount adjustable), what is coming and the monthly commitment.
export default function Recurring() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const q = useRecurring();
  const [post, setPost] = useState<{ item: DueRecurringItem; amount: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance"] });
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); hapticSave(); await refresh(); toast({ message: ok }); return true; } catch (e) {
      const message = e instanceof ApiError ? e.message : "Something went wrong. Try again.";
      setError(message); toast({ message, tone: "error" }); return false;
    }
  };

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const d = q.data;

  const postItem = async () => {
    if (!post) return;
    const minor = post.amount ? textToPaise(post.amount) : undefined;
    if (post.amount && minor === null) return setError("Enter the amount.");
    const e = validateOccurrence(post.item.ruleId, post.item.month, minor ?? undefined);
    if (Object.keys(e).length) return setError(Object.values(e)[0]);
    setError(null);
    if (await run(() => apiPost("/finance/recurring/due/post", { ruleId: post.item.ruleId, month: post.item.month, ...(minor ? { amountMinor: minor } : {}) }), `${label(post.item.rule)} posted`)) setPost(null);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void refresh()} />}>
      <Button title="Add recurring item" onPress={() => router.push("/finance/recurring-rule")} />
      <Card title="Monthly commitment">
        <Text style={muted}>Income {money(d.commitment.incomeMinor)} · Expenses {money(d.commitment.expenseMinor)}</Text>
      </Card>

      <Card title="Due">
        {d.due.length === 0 ? <Text style={muted}>Nothing due right now.</Text> : (
          <>
            <Text style={muted}>{d.due.length} {d.due.length === 1 ? "item" : "items"} · {money(dueTotal(d.due))}</Text>
            {d.due.map((i) => (
              <View key={`${i.ruleId}|${i.month}`} style={{ gap: 6, paddingVertical: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{label(i.rule)}</Text>
                  <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{money(i.rule.amountMinor)}</Text>
                </View>
                <Text style={muted}>Due {formatDayMonth(i.dueOn)} · {formatMonth(i.month)}</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1 }}><Button title="Post" onPress={() => void run(() => apiPost("/finance/recurring/due/post", { ruleId: i.ruleId, month: i.month }), `${label(i.rule)} posted`)} /></View>
                  <View style={{ flex: 1 }}><Button title="Edit amount" variant="outline" onPress={() => { setError(null); setPost({ item: i, amount: "" }); }} /></View>
                  <View style={{ flex: 1 }}><Button title="Skip" variant="outline" onPress={() => void run(() => apiPost("/finance/recurring/due/skip", { ruleId: i.ruleId, month: i.month }), `${formatMonth(i.month)} skipped`)} /></View>
                </View>
              </View>
            ))}
            {d.due.length > 1 ? <Button title="Post all" variant="outline" onPress={() => void run(async () => {
              const r = await apiPost<{ posted: number; failed: number }>("/finance/recurring/due/post-all");
              if (r.failed) throw new ApiError("partial", `${r.posted} posted, ${r.failed} couldn't be posted and stay due.`);
            }, "All due items posted")} /> : null}
          </>
        )}
      </Card>

      <Card title="Coming in the next 30 days">
        {d.upcoming.length === 0 ? <Text style={muted}>Nothing coming up.</Text> : d.upcoming.map((u) => (
          <View key={`${u.ruleId}|${u.month}`} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 36, alignItems: "center" }}>
            <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.regular, flex: 1 }}>{formatDayMonth(u.dueOn)} · {label(u.rule)}</Text>
            <Text style={muted}>{money(u.rule.amountMinor)}</Text>
          </View>
        ))}
      </Card>

      <Card title="Rules">
        {d.rules.length === 0 ? <Text style={muted}>No recurring items yet.</Text> : d.rules.map((r) => (
          <View key={r.id} style={{ gap: 6, paddingVertical: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{label(r)}</Text>
              <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{money(r.amountMinor)}</Text>
            </View>
            <Text style={muted}>{scheduleLabel(r.dayOfMonth)} · {r.mode === "auto" ? "Posts automatically" : "Asks first"} · {r.status}{r.nextDue ? ` · next ${formatDayMonth(r.nextDue)}` : ""}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Edit" variant="outline" onPress={() => router.push({ pathname: "/finance/recurring-rule", params: { rule: JSON.stringify(r) } })} /></View>
              <View style={{ flex: 1 }}>
                <Button title={r.paused ? "Resume" : "Pause"} variant="outline" disabled={r.status === "ended"} onPress={() => void run(() => apiPost(`/finance/recurring/${r.id}/${r.paused ? "resume" : "pause"}`), r.paused ? "Resumed" : "Paused")} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Delete" variant="destructive" onPress={async () => { if (await confirm({ title: `Delete ${label(r)}?`, message: "Transactions it already posted stay.", confirmLabel: "Delete", destructive: true })) void run(() => apiDelete(`/finance/recurring/${r.id}`), "Deleted"); }} />
              </View>
            </View>
          </View>
        ))}
      </Card>

      {d.suggestions.length ? (
        <Card title="Suggestions">
          {d.suggestions.map((s) => (
            <View key={s.key} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ ...muted, flex: 1 }}>{s.description} · {money(s.amountMinor)} · {scheduleLabel(s.dayOfMonth)} · seen {s.monthsSeen} of {s.windowMonths} months</Text>
              <Button title="Add" variant="outline" onPress={() => router.push({ pathname: "/finance/recurring-rule", params: { suggestion: JSON.stringify(s) } })} />
            </View>
          ))}
        </Card>
      ) : null}

      <BottomSheet visible={post !== null} onClose={() => setPost(null)} title={post ? `Post ${label(post.item.rule)}` : undefined}>
        {post ? (
          <>
            <Text style={muted}>Leave empty to post the usual {money(post.item.rule.amountMinor)}.</Text>
            <AmountField label="Amount for this month only" value={post.amount} onChange={(v) => setPost({ ...post, amount: v })} />
            <ErrorText>{error}</ErrorText>
            <Button title="Post" onPress={() => void postItem()} />
          </>
        ) : null}
      </BottomSheet>
    </ScrollView>
  );
}

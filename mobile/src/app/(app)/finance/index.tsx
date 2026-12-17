import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";

import { budgetLevel } from "@/lib/finance/budgets";
import type { MonthSummary } from "@/lib/finance/ledger";
import { formatMonth } from "@/lib/finance/month";
import { spendProgress } from "@/lib/finance/overview";

import { ExplainSheet } from "~/components/finance/explain-sheet";
import { Card, LinkText, Meter, money, SectionFailed, Term } from "~/components/finance/parts";
import { MonthBar } from "~/components/finance/month-bar";
import { TransactionRow } from "~/components/finance/transaction-row";
import { BarChart, LineChart } from "~/components/ui/charts";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { useOverview } from "~/lib/finance/use-overview";
import { useTheme } from "~/theme/theme";

// Carried forward + Income = Available − Spent = Remaining, totals across every account: the same
// MonthSummary the web's hero and the Months chain use.
export default function Overview() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { month } = useFinanceMonth();
  const q = useOverview(month);
  const [explain, setExplain] = useState(false);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  const refresh = () => { void qc.invalidateQueries({ queryKey: ["finance"] }); };
  if (q.isLoading) return <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}><MonthBar /><SkeletonRows /></ScrollView>;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const d = q.data;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={refresh} />}>
      <MonthBar />

      {d.state === "empty" ? (
        <Card title="Nothing here yet">
          <Text style={muted}>Add an account and your first transaction, or import a spreadsheet.</Text>
          <LinkText label="Add a transaction" onPress={() => router.push("/finance/transactions")} />
        </Card>
      ) : d.state === "before-start" && d.historyStart ? (
        <Card title={`No finance data before ${formatMonth(d.historyStart)}`}>
          <Text style={muted}>Your history starts in {formatMonth(d.historyStart)}.</Text>
        </Card>
      ) : !d.hero.ok ? (
        <Card><SectionFailed name="the month" /></Card>
      ) : d.hero.data ? (
        <Hero hero={d.hero.data} onExplain={() => setExplain(true)} />
      ) : null}

      <Card title="Accounts" action={<LinkText label="All accounts" onPress={() => router.push("/finance/accounts")} />}>
        {!d.accounts.ok ? <SectionFailed name="accounts" /> : d.accounts.data ? (
          <>
            <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 18 }}>Total {money(d.accounts.data.total)}</Text>
            {d.accounts.data.items.map((a) => (
              <View key={a.id} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 40, alignItems: "center", opacity: a.archived ? 0.6 : 1 }}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium }}>{a.icon ? `${a.icon} ` : ""}{a.name}{a.archived ? " (archived)" : ""}</Text>
                  <Text style={muted}>{a.netChange === 0 ? "No change" : `${money(a.netChange, { sign: true })} this month`}</Text>
                </View>
                <Text style={{ color: a.balance < 0 ? colors.destructive : colors.foreground, fontFamily: font.bold }}>{money(a.balance)}</Text>
              </View>
            ))}
          </>
        ) : <Text style={muted}>No accounts yet.</Text>}
      </Card>

      <Card title="Budgets" action={d.budgets.ok && d.budgets.data?.count ? <LinkText label="View all" onPress={() => router.push("/finance/budgets")} /> : undefined}>
        {!d.budgets.ok ? <SectionFailed name="budgets" /> : !d.budgets.data?.count ? (
          <>
            <Text style={muted}>No budgets yet. Set a monthly limit per category to track it here.</Text>
            <LinkText label="Set monthly budgets" onPress={() => router.push("/finance/budgets")} />
          </>
        ) : d.budgets.data.top.map((b) => {
          const level = budgetLevel(b.pct);
          return (
            <View key={b.categoryId} style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{b.icon ? `${b.icon} ` : ""}{b.name}</Text>
                <Text style={{ color: level === "over" ? colors.destructive : colors.mutedForeground, fontFamily: font.medium }}>{Math.round(b.pct)}%</Text>
              </View>
              <Meter
                pct={b.pct} tone={level} label={`${b.name} budget`}
                caption={`${money(b.spentMinor)} of ${money(b.budgetMinor)}`}
                right={b.remainingMinor < 0 ? `${money(-b.remainingMinor)} over` : `${money(b.remainingMinor)} left`}
              />
            </View>
          );
        })}
      </Card>

      {d.isCurrentMonth && d.due.ok && d.due.data ? (
        <Card title="Due this month" action={<LinkText label="Recurring" onPress={() => router.push("/finance/recurring")} />}>
          {d.due.data.items.length === 0 ? <Text style={muted}>Nothing due right now.</Text> : (
            <>
              <Text style={muted}>{d.due.data.items.length} {d.due.data.items.length === 1 ? "item" : "items"} · {money(d.due.data.items.reduce((s, i) => s + i.rule.amountMinor, 0))}</Text>
              {d.due.data.items.map((i) => (
                <View key={`${i.ruleId}|${i.month}`} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 40, alignItems: "center" }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{i.rule.description ?? i.rule.categoryName ?? "Recurring"} · {i.dueOn}</Text>
                  <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{money(i.rule.amountMinor)}</Text>
                </View>
              ))}
              <LinkText label="Post or skip" onPress={() => router.push("/finance/recurring")} />
            </>
          )}
        </Card>
      ) : null}

      <Card title="Recent" action={<LinkText label="All transactions" onPress={() => router.push("/finance/transactions")} />}>
        {!d.recent.ok ? <SectionFailed name="recent transactions" /> : d.recent.data?.length ? (
          d.recent.data.map((t) => <TransactionRow key={t.id} item={t} onPress={() => router.push("/finance/transactions")} />)
        ) : <Text style={muted}>No transactions in {formatMonth(d.month)}.</Text>}
      </Card>

      <Card title="Last 6 months" action={<LinkText label="Months" onPress={() => router.push("/finance/months")} />}>
        {!d.trend.ok ? <SectionFailed name="the trend" /> : d.trend.data.length < 2 ? <Text style={muted}>The trend appears once there are two months of history.</Text> : (
          <>
            <Text style={muted}>Income and spent</Text>
            <BarChart title="Spent per month" data={d.trend.data.map((p) => ({ label: formatMonth(p.month), value: p.spent }))} format={(n) => money(n, { compact: true })} color={colors.chart[2]} />
            <Text style={muted}>Closing balance</Text>
            <LineChart title="Closing balance per month" data={d.trend.data.map((p) => ({ label: formatMonth(p.month), value: p.closing }))} format={(n) => money(n, { compact: true })} color={colors.chart[1]} />
          </>
        )}
      </Card>
      <ExplainSheet month={explain ? d.month : null} onClose={() => setExplain(false)} />
    </ScrollView>
  );
}

function Hero({ hero, onExplain }: { hero: { summary: MonthSummary }; onExplain: () => void }) {
  const { colors, font } = useTheme();
  const { summary } = hero;
  const { pct, overspentBy } = spendProgress(summary);
  const caption = overspentBy > 0 ? `Overspent by ${money(overspentBy)}` : `${money(summary.spent)} of ${money(summary.available)} spent`;
  const tone = overspentBy > 0 || pct === null || pct > 100 ? "over" : pct >= 80 ? "warning" : "neutral";
  return (
    <Card>
      <Term label="Carried forward" value={summary.carriedForward} onPress={onExplain} />
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>+</Text>
      <Term label="Income" value={summary.income} />
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>= Available {money(summary.available)}</Text>
      <Term label="Spent" value={summary.spent} />
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>=</Text>
      <Term label={summary.isDeficit ? "Overspent" : "Remaining"} value={summary.remaining} negative={summary.isDeficit} big />
      <Meter pct={pct} tone={tone} label="Spent this month" caption={caption} right={pct !== null && overspentBy === 0 ? `${Math.round(pct)}%` : undefined} />
      {summary.adjustments !== 0 ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>Includes {money(summary.adjustments, { sign: true })} balance adjustments</Text> : null}
    </Card>
  );
}

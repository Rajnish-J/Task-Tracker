import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";

import { REPORT_RANGE_LABELS, REPORT_RANGE_VALUES, type ReportRange } from "@/lib/finance/constants";
import { formatMonth } from "@/lib/finance/month";

import { AccountFilter } from "~/components/finance/account-filter";
import { Card, Meter, money } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { TransactionRow } from "~/components/finance/transaction-row";
import { BarChart, DonutChart, LineChart } from "~/components/ui/charts";
import { EmptyState, ErrorState, SkeletonRows } from "~/components/ui/list";
import { breakdownSlices, closingPoints, compact, incomePoints, savingsText, spentPoints, type CategoryKind } from "~/lib/finance/reports";
import { useReports } from "~/lib/finance/use-reports";
import { useTheme } from "~/theme/theme";

// Reports for a range and an account. The KPIs are built from the same months chain as the Months screen.
export default function Reports() {
  const { colors, font } = useTheme();
  const qc = useQueryClient();
  const [range, setRange] = useState<ReportRange>("12m");
  const [account, setAccount] = useState<string | null>(null);
  const [kind, setKind] = useState<CategoryKind>("expense");
  const q = useReports(range, account);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  const filters = (
    <View style={{ gap: 8 }}>
      <Chips label="Range" value={range} options={REPORT_RANGE_VALUES.map((v) => ({ value: v, label: REPORT_RANGE_LABELS[v] }))} onChange={(v) => v && setRange(v)} />
      <AccountFilter value={account} onChange={setAccount} />
    </View>
  );
  if (q.isLoading) return <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>{filters}<SkeletonRows /></ScrollView>;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const { data, comparison } = q.data;
  const d = data;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void qc.invalidateQueries({ queryKey: ["finance", "reports"] })} />}>
      {filters}
      {q.data.fellBack ? <Text style={muted}>That account isn&apos;t available, so all accounts are shown.</Text> : null}
      {!d ? <EmptyState title="No reports yet" hint="Reports appear once you have some history." /> : (
        <>
          <Text style={muted}>{formatMonth(d.resolved.from)} – {formatMonth(d.resolved.to)} · {d.kpis.months} {d.kpis.months === 1 ? "month" : "months"}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {[
              ["Income", money(d.kpis.incomeMinor)], ["Spent", money(d.kpis.spentMinor)],
              ["Net", money(d.kpis.netMinor, { sign: true })], ["Savings", savingsText(d.kpis.savingsRate)],
              ["Avg monthly spend", money(d.kpis.averageMonthlySpendMinor)], ["Balance", money(d.kpis.balanceMinor)],
            ].map(([label, value]) => (
              <View key={label} style={{ width: "48%", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }}>
                <Text style={muted}>{label}</Text>
                <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 18 }}>{value}</Text>
              </View>
            ))}
          </View>

          {d.points.length > 1 ? (
            <>
              <Card title="Income vs spent">
                <Text style={muted}>Income per month</Text>
                <BarChart title="Income per month" data={incomePoints(d)} format={compact} color="#059669" />
                <Text style={muted}>Spent per month</Text>
                <BarChart title="Spent per month" data={spentPoints(d)} format={compact} color={colors.chart[2]} />
              </Card>
              <Card title="Balance">
                <LineChart title="Closing balance per month" data={closingPoints(d)} format={compact} color={colors.chart[1]} />
              </Card>
            </>
          ) : null}

          <Card title="Categories">
            <Chips label="Kind" value={kind} options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} onChange={(v) => v && setKind(v)} />
            {(() => {
              const b = breakdownSlices(d, kind);
              if (!b.slices.length) return <Text style={muted}>No {kind} in this range.</Text>;
              return (
                <>
                  <DonutChart title={`${kind} by category`} data={b.slices} centerLabel={compact(b.total)} format={compact} />
                  {b.rows.map((r) => (
                    <View key={r.id ?? r.name} style={{ gap: 2 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, flex: 1 }}>{r.icon ? `${r.icon} ` : ""}{r.name}</Text>
                        <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{money(r.totalMinor)}</Text>
                      </View>
                      <Meter pct={r.share * 100} tone="neutral" label={`${r.name} share`} caption={`${(r.share * 100).toFixed(1)}%`} />
                    </View>
                  ))}
                </>
              );
            })()}
          </Card>

          {comparison?.rows.length ? (
            <Card title={`${formatMonth(comparison.month)} vs your average`}>
              {comparison.rows.map((r) => (
                <View key={r.id ?? r.name} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 36, alignItems: "center" }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.regular, flex: 1 }}>{r.name}</Text>
                  <Text style={muted}>{money(r.currentMinor)} · avg {money(r.averageMinor)}{r.deltaPct === null ? " · new" : ` · ${r.deltaPct > 0 ? "+" : ""}${Math.round(r.deltaPct * 100)}%`}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card title="Top spends">
            {d.topSpends.length ? d.topSpends.map((t) => <TransactionRow key={t.id} item={t} />) : <Text style={muted}>No spends in this range.</Text>}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

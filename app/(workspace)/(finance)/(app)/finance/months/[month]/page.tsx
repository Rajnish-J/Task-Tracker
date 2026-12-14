import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FinanceHeader } from "@/components/finance/finance-header";
import { CarryForwardEquation } from "@/components/finance/overview/carry-forward-equation";
import { MonthStatement, StatementActions } from "@/components/finance/months/month-statement";
import { Card, CardContent } from "@/components/ui/card";
import { getLedger, getLedgerStart, getMonthStatementRows } from "@/lib/finance/data";
import { summarise } from "@/lib/finance/ledger";
import { addMonths, compareMonths, currentMonth, formatMonth, isSelectableMonth } from "@/lib/finance/month";
import { buildStatement } from "@/lib/finance/months";
import { getHealthToday } from "@/lib/health/today";

type Params = Promise<{ month: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { month } = await params;
  const today = await getHealthToday();
  return { title: isSelectableMonth(month, today) ? formatMonth(month) : "Month" };
}

// One month's statement (spec 6 FT-MONTH-02). The segment is a YYYY-MM key; a
// malformed or future month is a 404. Opening and closing come from the shared
// ledger and the rows from the Transactions query, so the last running balance
// equals the closing line.
export default async function FinanceMonthStatementPage({ params }: { params: Params }) {
  const { month } = await params;
  const today = await getHealthToday();
  if (!isSelectableMonth(month, today)) notFound();

  const start = await getLedgerStart();
  const header = (
    <FinanceHeader
      title={formatMonth(month)}
      description="Opening balance, every transaction and the closing balance that carries forward."
      breadcrumb={{ parent: { label: "Months", href: "/finance/months" } }}
      actions={<StatementActions month={month} />}
    />
  );

  if (start === null || compareMonths(month, start) < 0) {
    return (
      <>
        {header}
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-14 text-center">
          <p className="font-medium">
            {start ? `No finance data before ${formatMonth(start)}` : "No finance data yet"}
          </p>
          {start ? (
            <Link href={`/finance/months/${start}`} className="text-sm text-primary underline-offset-4 hover:underline">
              Go to {formatMonth(start)}
            </Link>
          ) : null}
        </div>
      </>
    );
  }

  const [ledger, rows] = await Promise.all([
    getLedger({ from: month, to: month }, today),
    getMonthStatementRows(month, null),
  ]);
  const ledgerMonth = ledger.total[0];
  const summary = summarise(ledgerMonth);
  const statement = buildStatement(ledgerMonth.opening, rows, null);
  const previous = compareMonths(month, start) > 0 ? addMonths(month, -1) : null;
  const next = addMonths(month, 1);

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Card className="bg-card/80 backdrop-blur">
          <CardContent>
            <CarryForwardEquation summary={summary} previous={previous} next={next} />
          </CardContent>
        </Card>
        <MonthStatement
          statement={statement}
          month={month}
          previous={previous}
          next={next}
          isInProgress={month === currentMonth(today)}
          accountId={null}
        />
      </div>
    </>
  );
}

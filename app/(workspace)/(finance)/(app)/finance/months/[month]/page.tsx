import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FinanceHeader } from "@/components/finance/finance-header";
import { MonthNav } from "@/components/finance/months/month-nav";
import { MonthsAccountFilter } from "@/components/finance/months/months-account-filter";
import { MonthStatement, StatementActions } from "@/components/finance/months/month-statement";
import { CarryForwardEquation } from "@/components/finance/overview/carry-forward-equation";
import { Card, CardContent } from "@/components/ui/card";
import { getFinanceAccounts, getLedger, getLedgerStart, getMonthStatementRows } from "@/lib/finance/data";
import { summarise } from "@/lib/finance/ledger";
import { formatMoney } from "@/lib/finance/money";
import { addMonths, compareMonths, currentMonth, formatMonth, isSelectableMonth } from "@/lib/finance/month";
import { buildStatement, resolveAccountParam } from "@/lib/finance/months";
import { getFinanceToday } from "@/lib/finance/today";

type Params = Promise<{ month: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { month } = await params;
  const today = await getFinanceToday();
  return { title: isSelectableMonth(month, today) ? formatMonth(month) : "Month" };
}

// One month's statement (spec 6 FT-MONTH-02 and 04). The segment is a YYYY-MM
// key; a malformed or future month is a 404. Opening and closing come from the
// shared ledger and the rows from the Transactions query, so the last running
// balance equals the closing line. `?account=` scopes everything to one
// account; an unknown or archived id falls back to all accounts with a note.
export default async function FinanceMonthStatementPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { month } = await params;
  const today = await getFinanceToday();
  if (!isSelectableMonth(month, today)) notFound();

  const [start, accounts] = await Promise.all([getLedgerStart(), getFinanceAccounts()]);
  const { accountId, fellBack } = resolveAccountParam(
    (await searchParams).account,
    accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
  );
  const account = accountId ? accounts.find((a) => a.id === accountId) : undefined;

  const thisMonth = currentMonth(today);
  const hasPrevious = start !== null && compareMonths(month, start) > 0;
  const hasNext = compareMonths(month, thisMonth) < 0;
  const previous = hasPrevious ? addMonths(month, -1) : null;
  const next = addMonths(month, 1);

  const header = (
    <FinanceHeader
      title={formatMonth(month)}
      description={
        account
          ? `${account.name}: opening balance, every transaction and the closing balance that carries forward.`
          : "Opening balance, every transaction and the closing balance that carries forward."
      }
      breadcrumb={{ parent: { label: "Months", href: "/finance/months" } }}
      actions={
        <>
          <MonthNav previous={previous} next={hasNext ? next : null} account={accountId} />
          <MonthsAccountFilter
            accounts={accounts.filter((a) => a.archivedAt === null).map((a) => ({ id: a.id, name: a.name }))}
            value={accountId}
          />
          <StatementActions month={month} />
        </>
      }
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
    getLedger({ from: month, to: month, accountIds: accountId ? [accountId] : undefined }, today),
    getMonthStatementRows(month, accountId),
  ]);
  const ledgerMonth = ledger.total[0];
  const summary = summarise(ledgerMonth);
  const statement = buildStatement(ledgerMonth.opening, rows, accountId);
  const hasTransferActivity = statement.transfersInMinor !== 0 || statement.transfersOutMinor !== 0;

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        {fellBack ? (
          <p role="status" className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            That account isn&apos;t available, so all accounts are shown.
          </p>
        ) : null}
        <Card className="bg-card/80 backdrop-blur">
          <CardContent className="flex flex-col gap-3">
            <CarryForwardEquation
              summary={summary}
              previous={previous}
              next={next}
              explain={accountId === null}
              account={accountId}
            />
            {/* One account's balance also moves with transfers and adjustments. */}
            {accountId && (hasTransferActivity || statement.adjustmentsMinor !== 0) ? (
              <p className="text-xs text-muted-foreground">
                Also moving this balance:
                {statement.transfersInMinor !== 0 ? ` transfers in ${formatMoney(statement.transfersInMinor)},` : ""}
                {statement.transfersOutMinor !== 0 ? ` transfers out ${formatMoney(statement.transfersOutMinor)},` : ""}
                {statement.adjustmentsMinor !== 0
                  ? ` adjustments ${formatMoney(statement.adjustmentsMinor, { sign: true })},`
                  : ""}
                {" "}
                already included in Remaining.
              </p>
            ) : null}
          </CardContent>
        </Card>
        <MonthStatement
          statement={statement}
          month={month}
          previous={previous}
          next={next}
          isInProgress={month === thisMonth}
          accountId={accountId}
        />
      </div>
    </>
  );
}

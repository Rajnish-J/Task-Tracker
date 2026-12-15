import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { TransactionFilters } from "@/components/finance/transaction-filters";
import { TransactionsSummary } from "@/components/finance/transactions-summary";
import { TransactionsTable } from "@/components/finance/transactions-table";
import {
  getMonthSummary,
  getTransactionFormData,
  getTransactionsPage,
  getTransactionTotals,
} from "@/lib/finance/data";
import { hasActiveFilters, parseTransactionFilters, searchFromParams } from "@/lib/finance/transaction-filters";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Transactions" };

// Every transaction of the selected month, or of a custom range, with filters
// and search (spec 5 FT-TXN-04). The filters are URL params, so they survive a
// reload and Back / forward; the page re-renders on the server on each change.
export default async function FinanceTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = await getFinanceToday();
  const params = await searchParams;
  const filters = parseTransactionFilters(params, today);
  const filtered = hasActiveFilters(filters);

  const [page, totals, summaries, formData] = await Promise.all([
    getTransactionsPage(filters),
    filtered || filters.isCustomRange ? getTransactionTotals(filters) : Promise.resolve(null),
    filters.isCustomRange ? Promise.resolve(null) : getMonthSummary(filters.month, today),
    getTransactionFormData(today),
  ]);
  const search = searchFromParams(params);

  return (
    <>
      <FinanceHeader
        title="Transactions"
        description="Every income, expense and transfer, with search and filters."
        monthScoped
      />
      <div className="flex flex-col gap-4">
        <TransactionsSummary summary={summaries?.total ?? null} filtered={totals} />
        <TransactionFilters filters={filters} accounts={formData.accounts} categories={formData.categories} />
        {/* Keyed by the filters: a change starts a fresh list (and page cursor). */}
        <TransactionsTable
          key={search}
          initialRows={page.rows}
          initialCursor={page.nextCursor}
          search={search}
          hasFilters={filtered || filters.isCustomRange}
        />
      </div>
    </>
  );
}

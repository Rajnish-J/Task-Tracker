import { useQueryClient } from "@tanstack/react-query";
import { Redirect, usePathname } from "expo-router";
import { useEffect } from "react";

import { ModuleTabs } from "~/components/module-tabs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { FinanceMonthProvider } from "~/lib/finance/month-context";
import { apiPost } from "~/lib/api/client";
import { useFinanceSetup } from "~/lib/finance/use-setup";
import { ArrowLeftRight, Ellipsis, Wallet } from "~/theme/icons";

// Until setup is finished there are no accounts, so every finance screen sends the person to the wizard.
export default function FinanceLayout() {
  const q = useFinanceSetup();
  const path = usePathname();
  const qc = useQueryClient();
  const done = q.data?.setupComplete;
  // What the web's layout does on every visit: post what auto-mode recurring rules have come due.
  useEffect(() => {
    if (!done) return;
    apiPost<{ generated: number }>("/finance/on-open")
      .then((r) => { if (r.generated > 0) void qc.invalidateQueries({ queryKey: ["finance"] }); })
      .catch(() => undefined);
  }, [done, qc]);
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.setupComplete && !path.endsWith("/setup")) return <Redirect href="/finance/setup" />;
  return (
    <FinanceMonthProvider>
    <ModuleTabs
      module="finance"
      hidden={["setup", "transaction", "months", "months/[month]", "accounts", "account", "budgets", "recurring", "recurring-rule", "reports", "categories", "settings", "import"]}
      tabs={[
        { name: "index", title: "Overview", icon: Wallet },
        { name: "transactions", title: "Transactions", icon: ArrowLeftRight },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
    </FinanceMonthProvider>
  );
}

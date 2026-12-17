import { Redirect, usePathname } from "expo-router";

import { ModuleTabs } from "~/components/module-tabs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useFinanceSetup } from "~/lib/finance/use-setup";
import { ArrowLeftRight, Ellipsis, Wallet } from "~/theme/icons";

// Until setup is finished there are no accounts, so every finance screen sends the person to the wizard.
export default function FinanceLayout() {
  const q = useFinanceSetup();
  const path = usePathname();
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.setupComplete && !path.endsWith("/setup")) return <Redirect href="/finance/setup" />;
  return (
    <ModuleTabs
      module="finance"
      hidden={["setup"]}
      tabs={[
        { name: "index", title: "Overview", icon: Wallet },
        { name: "transactions", title: "Transactions", icon: ArrowLeftRight },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}

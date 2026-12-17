import { ModuleTabs } from "~/components/module-tabs";
import { ArrowLeftRight, Ellipsis, Wallet } from "~/theme/icons";

export default function FinanceLayout() {
  return (
    <ModuleTabs
      module="finance"
      tabs={[
        { name: "index", title: "Overview", icon: Wallet },
        { name: "transactions", title: "Transactions", icon: ArrowLeftRight },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}

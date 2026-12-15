import { Construction } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { FINANCE_ACCENT_CLASSES, getFinanceNavItem, type FinanceNavKey } from "@/lib/finance/nav";
import { cn } from "@/lib/utils";

// Empty state for finance pages whose content lands in a later spec. Takes
// the page's nav key for its icon and accent.
export function FinancePagePlaceholder({
  page,
  title = "Coming soon",
  message,
}: {
  page?: FinanceNavKey;
  title?: string;
  message: string;
}) {
  const item = page ? getFinanceNavItem(page) : null;
  const Icon = item?.icon ?? Construction;

  return (
    <Card className="border-dashed bg-card/60 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-2xl",
            FINANCE_ACCENT_CLASSES[item?.accent ?? "amber"].soft,
          )}
        >
          <Icon className="size-6" />
        </span>
        <p className="text-base font-medium">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      </CardContent>
    </Card>
  );
}

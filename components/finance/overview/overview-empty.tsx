import Link from "next/link";
import { FileSpreadsheet, Plus, Wallet } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Shown when there are no accounts or transactions yet (spec 4 FT-OVER-05).
export function OverviewEmpty() {
  return (
    <Card className="border-dashed bg-card/60 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400">
          <Wallet className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-medium">Nothing to show yet</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Bring in your history from Excel, or record your first transaction. The month summary, budgets and trend
            fill in from there.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/finance/import" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            <FileSpreadsheet />
            Import your Excel history
          </Link>
          <Link href="?add=expense" className={cn(buttonVariants({ size: "lg" }))}>
            <Plus />
            Add your first transaction
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

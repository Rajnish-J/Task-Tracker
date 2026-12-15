"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// One Overview widget that couldn't load (spec 4 FT-OVER-05). The rest of the
// page still renders; Retry re-runs the server render without a full reload.
export function OverviewSectionError({ title, className }: { title: string; className?: string }) {
  const router = useRouter();
  const [retrying, startRetry] = React.useTransition();

  return (
    <Card role="alert" className={cn("bg-card/80 backdrop-blur", className)}>
      <CardContent className="flex flex-col items-start gap-3 py-2">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
            <TriangleAlert className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-medium">{title} couldn&apos;t be loaded</p>
            <p className="text-xs text-muted-foreground">The rest of the page is up to date.</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={retrying}
          onClick={() => startRetry(() => router.refresh())}
        >
          <RotateCcw />
          {retrying ? "Retrying…" : "Retry"}
        </Button>
      </CardContent>
    </Card>
  );
}

"use client";

import * as React from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

// Error boundary for every health page (spec 8 HT-DASH-06). It sits inside the
// health layout, so the rail and the dock stay usable, and "Try again"
// re-fetches and re-renders the page. The message is generic: in production a
// server error's text is not sent to the client, only its digest.
export default function HealthError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card role="alert" className="mx-auto mt-6 max-w-lg bg-card/80 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
          <TriangleAlert className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Your health data couldn&apos;t be loaded</h1>
          <p className="text-sm text-muted-foreground">
            Something went wrong on our side. Nothing you logged was lost. Try again in a moment.
          </p>
          {error.digest ? <p className="text-xs text-muted-foreground">Reference: {error.digest}</p> : null}
        </div>
        <Button type="button" onClick={() => unstable_retry()}>
          <RotateCcw />
          Try again
        </Button>
      </CardContent>
    </Card>
  );
}

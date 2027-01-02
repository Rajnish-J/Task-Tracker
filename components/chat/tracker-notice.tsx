"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useTrackerConsent } from "@/hooks/use-chat-preferences";
import { TRACKER_LABELS, type ConsentTracker } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

const SENT: Record<ConsentTracker, string> = {
  health: "meals, water, activity, weight and targets",
  finance: "accounts, balances, transactions, budgets and recurring items",
};

// Asked before the assistant reads anything in Health or Finance
// (CHAT-TRACK-03).
export function TrackerNotice({
  tracker,
  disabled,
  onAllowed,
  onDecline,
  className,
}: {
  tracker: ConsentTracker;
  // While a reply is still being written.
  disabled?: boolean;
  onAllowed?: () => void;
  onDecline: () => void;
  className?: string;
}) {
  const { trackers, setAllowed } = useTrackerConsent();
  const [saving, setSaving] = React.useState(false);
  const label = TRACKER_LABELS[tracker];

  // Also gone once allowed anywhere else.
  if (trackers.includes(tracker) && !saving) return null;

  const allow = async () => {
    setSaving(true);
    const saved = await setAllowed(tracker, true);
    setSaving(false);
    if (saved) onAllowed?.();
  };

  return (
    <div
      role="group"
      aria-label={`Allow the assistant to use ${label}`}
      className={cn("rounded-lg border bg-muted/40 p-3 text-sm", className)}
    >
      <p className="flex items-start gap-2 font-medium">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
        Let the assistant use your {label} data?
      </p>
      <div className="space-y-1.5 pt-1 pl-6 text-xs text-muted-foreground">
        <p>
          To answer, it sends what it needs of your {SENT[tracker]} to the AI providers Groq and
          Google. Google&apos;s free tier may use it to improve its products.
        </p>
        <p>
          You can turn this off in Tools at any time. That does not remove what earlier chats already
          contain.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 pt-2 pl-6">
        <Button size="sm" disabled={disabled || saving} onClick={() => void allow()}>
          Allow
        </Button>
        <Button size="sm" variant="outline" disabled={saving} onClick={onDecline}>
          Not now
        </Button>
      </div>
    </div>
  );
}

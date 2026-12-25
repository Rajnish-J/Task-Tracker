"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ApprovalView } from "@/lib/ai/chat-types";
import { approvalOutcome, isOpen } from "@/lib/ai/client/messages";

export type Decide = (approval: ApprovalView, decision: "approve" | "cancel") => Promise<void>;

// A delete waiting for the user (CHAT-SAFE-02): what goes, and two buttons.
export function ApprovalCard({
  approval,
  disabled,
  onDecide,
}: {
  approval: ApprovalView;
  // While a reply is still being written.
  disabled: boolean;
  onDecide: Decide;
}) {
  const [busy, setBusy] = React.useState(false);
  // Turns the buttons off when the time runs out, without a reload.
  const [, rerender] = React.useReducer((n: number) => n + 1, 0);
  const open = isOpen(approval);

  React.useEffect(() => {
    if (!open) return;
    const timer = setTimeout(rerender, Math.max(0, Date.parse(approval.expiresAt) - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [open, approval.expiresAt]);

  const decide = async (decision: "approve" | "cancel") => {
    setBusy(true);
    await onDecide(approval, decision).finally(() => setBusy(false));
  };

  return (
    <div
      role="group"
      aria-label={approval.title}
      className="mx-1.5 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
    >
      <p className="flex items-start gap-2 font-medium break-words">
        <Trash2 aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span className="min-w-0">{approval.title}?</span>
      </p>
      {approval.detail ? <p className="pt-1 pl-6 text-xs text-muted-foreground">{approval.detail}</p> : null}
      {open ? (
        <div className="flex flex-wrap gap-2 pt-2 pl-6">
          <Button size="sm" variant="destructive" disabled={disabled || busy} onClick={() => decide("approve")}>
            Delete
          </Button>
          <Button size="sm" variant="outline" disabled={disabled || busy} onClick={() => decide("cancel")}>
            Cancel
          </Button>
        </div>
      ) : (
        <p role="status" className="pt-2 pl-6 text-xs font-medium">
          {approvalOutcome(approval)}
        </p>
      )}
    </div>
  );
}

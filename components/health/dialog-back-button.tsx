"use client";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

// "Back to the chooser" in an add dialog's header (spec 9 HT-ADD-02). Only
// shown when the dialog was reached from the dashboard's "What are you
// adding?" step.
export function DialogBackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="-ml-1.5 shrink-0"
      aria-label="Back to what you're adding"
      onClick={onClick}
    >
      <ArrowLeft />
    </Button>
  );
}

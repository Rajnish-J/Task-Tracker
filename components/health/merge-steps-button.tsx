"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Combine } from "lucide-react";
import { toast } from "sonner";

import { mergeStepEntries, restoreActivity } from "@/app/health-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { isRedirectError } from "@/lib/toast-action";

// "Merge today's step entries" (spec 7 HT-ACT-06): shown on the steps page
// when today has two or more steps-only entries. It sums their steps,
// duration and distance into one entry; Undo puts the originals back.

const format = new Intl.NumberFormat("en-US");

export function MergeStepsButton({ logDate, ids, steps }: { logDate: string; ids: string[]; steps: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function merge() {
    startTransition(async () => {
      try {
        const result = await mergeStepEntries({ logDate, ids });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setOpen(false);
        const { undoToken, count } = result.data;
        toast.success(`Merged ${count} entries into ${format.format(result.data.steps)} steps`, {
          duration: HEALTH_LIMITS.activity.undoSeconds * 1000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                const restored = await restoreActivity(undoToken);
                if (!restored.ok) {
                  toast.error(restored.message);
                  return;
                }
                toast.success(`Restored ${count} entries`);
                router.refresh();
              } catch (error) {
                if (isRedirectError(error)) throw error;
                toast.error("Couldn't undo the merge.");
              }
            },
          },
        });
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("Couldn't merge the entries. Please try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm">
            <Combine />
            Merge today&apos;s {ids.length} step entries
          </Button>
        }
      />
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Merge today&apos;s step entries?</DialogTitle>
          <DialogDescription>
            {ids.length} entries become one with {format.format(steps)} steps. Their durations and distances are added up and
            the burn is recalculated. You can undo for a few seconds.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" disabled={pending} onClick={merge}>
            {pending ? "Merging..." : "Merge"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

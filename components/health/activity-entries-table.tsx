"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteActivity, restoreActivity } from "@/app/health-actions";
import { ActivityEditDialog } from "@/components/health/activity-log-dialog";
import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  describeActivity,
  formatKcal,
  formatKm,
  formatMinutes,
  type ActivityEntryRow,
} from "@/lib/health/activity";
import type { BurnWeight } from "@/lib/health/calculations";
import { ACTIVITY_TYPE_LABELS, HEALTH_LIMITS, INTENSITY_LABELS } from "@/lib/health/constants";
import { formatIsoDate, formatTimeOfDay } from "@/lib/health/dates";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { cn } from "@/lib/utils";

// The entries behind a steps or workouts page (spec 7 HT-ACT-03/04): one row
// per logged walk or workout, newest first, each with edit and delete.
// "steps" leads with the step count; "workouts" with the type, intensity and
// burn. Deleting asks first, then offers a 5-second Undo that puts the exact
// row back (HT-ACT-06).

export type ActivityTableVariant = "steps" | "workouts";

const stepsFormat = new Intl.NumberFormat("en-US");

export function ActivityEntriesTable({
  entries,
  variant,
  today,
  timeZone,
  burnWeight,
}: {
  entries: ActivityEntryRow[];
  variant: ActivityTableVariant;
  today: string;
  timeZone: string | null;
  burnWeight: BurnWeight;
}) {
  const [editing, setEditing] = React.useState<ActivityEntryRow | null>(null);
  // `?entry=<id>` opens that entry's editor when it's in this table (spec 9
  // HT-ADD-06); closing removes the param.
  const [entryParam, clearEntryParam] = useHealthDeepLink("entry");
  const linked = entryParam ? (entries.find((entry) => entry.id === entryParam) ?? null) : null;
  const editorEntry = editing ?? linked;

  return (
    <>
      <ScrollArea viewportClassName="max-h-[28rem]">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Date</TableHead>
              {variant === "steps" ? (
                <>
                  <TableHead className="text-right">Steps</TableHead>
                  <TableHead className="text-right">Distance</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                </>
              ) : (
                <>
                  <TableHead>Activity</TableHead>
                  <TableHead>Intensity</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                  <TableHead className="text-right">Distance</TableHead>
                  <TableHead className="text-right">Est. burn</TableHead>
                </>
              )}
              <TableHead className="w-20">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} variant={variant} today={today} timeZone={timeZone} onEdit={setEditing} />
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
      <ActivityEditDialog
        entry={editorEntry}
        today={today}
        burnWeight={burnWeight}
        open={editorEntry !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          if (entryParam) clearEntryParam();
        }}
      />
    </>
  );
}

function EntryRow({
  entry,
  variant,
  today,
  timeZone,
  onEdit,
}: {
  entry: ActivityEntryRow;
  variant: ActivityTableVariant;
  today: string;
  timeZone: string | null;
  onEdit: (entry: ActivityEntryRow) => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const [hidden, setHidden] = React.useState(false);
  const label = describeActivity(entry);
  const date = entry.logDate === today ? "Today" : formatIsoDate(entry.logDate, { withYear: true });

  function remove() {
    startTransition(async () => {
      try {
        const result = await deleteActivity(entry.id);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setConfirming(false);
        setHidden(true);
        const { undoToken } = result.data;
        toast.success(HEALTH_FEEDBACK.entryDeleted, {
          description: label,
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
                setHidden(false);
                toast.success(HEALTH_FEEDBACK.entryRestored, { description: label });
                router.refresh();
              } catch (error) {
                if (isRedirectError(error)) throw error;
                toast.error("Couldn't restore the entry.");
              }
            },
          },
        });
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("delete the entry"), { action: { label: "Retry", onClick: remove } });
      }
    });
  }

  if (hidden) return null;

  return (
    <TableRow className={cn(pending && "opacity-60")}>
      <TableCell className="whitespace-nowrap">
        {date}
        {variant === "steps" && entry.type !== "walking" ? (
          <span className="ml-1.5 text-xs text-muted-foreground">· {ACTIVITY_TYPE_LABELS[entry.type]}</span>
        ) : null}
        {entry.loggedAt ? (
          <span className="block text-xs text-muted-foreground">{formatTimeOfDay(entry.loggedAt, timeZone)}</span>
        ) : null}
      </TableCell>
      {variant === "steps" ? (
        <>
          <TableCell className="text-right font-medium tabular-nums">
            {entry.steps === null ? "—" : stepsFormat.format(entry.steps)}
          </TableCell>
          <TableCell className="text-right tabular-nums text-muted-foreground">{formatKm(entry.distanceKm)}</TableCell>
          <TableCell className="text-right tabular-nums text-muted-foreground">{formatMinutes(entry.durationMin)}</TableCell>
        </>
      ) : (
        <>
          <TableCell className="max-w-48">
            <span className="font-medium">{ACTIVITY_TYPE_LABELS[entry.type]}</span>
            {entry.notes ? <span className="block truncate text-xs text-muted-foreground">{entry.notes}</span> : null}
          </TableCell>
          <TableCell>
            {entry.durationMin === null ? (
              <span className="text-muted-foreground">—</span>
            ) : (
              <Badge variant="secondary">{INTENSITY_LABELS[entry.intensity]}</Badge>
            )}
          </TableCell>
          <TableCell className="text-right tabular-nums">{formatMinutes(entry.durationMin)}</TableCell>
          <TableCell className="text-right tabular-nums text-muted-foreground">{formatKm(entry.distanceKm)}</TableCell>
          <TableCell className="text-right tabular-nums">
            {formatKcal(entry.caloriesBurned)}
            {entry.caloriesBurned !== null && entry.caloriesBurnedManual ? (
              <span className="ml-1 text-[11px] text-muted-foreground">(yours)</span>
            ) : null}
          </TableCell>
        </>
      )}
      <TableCell>
        <div className="flex justify-end">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${label}, ${date}`} onClick={() => onEdit(entry)}>
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${label}, ${date}`}
            onClick={() => setConfirming(true)}
            disabled={pending}
          >
            <Trash2 />
          </Button>
        </div>
        <Dialog open={confirming} onOpenChange={setConfirming}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Delete {label}?</DialogTitle>
              <DialogDescription>
                {date === "Today" ? "Today's" : `${date}'s`} totals go down by this entry. You can undo for a few seconds.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
                {pending ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </TableCell>
    </TableRow>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { GlassWater, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteWater, restoreWater } from "@/app/health-actions";
import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { WaterEditDialog } from "@/components/health/water-log-dialog";
import { WaterPresetButtons } from "@/components/health/water-quick-add";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { parseIsoDate } from "@/lib/health/dates";
import { formatMl, type WaterDayGroup, type WaterEntryRow } from "@/lib/health/water";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { cn } from "@/lib/utils";

// The drinks in the range, grouped by day (newest first) and ordered by time
// within a day (spec 6 HT-WATER-03). "Today" lists only today; longer ranges
// list earlier days too, so a backfilled drink can still be fixed. Deleting
// offers a 5-second Undo that puts the exact row back (HT-WATER-04).

function dayHeading(date: string, today: string): string {
  if (date === today) return "Today";
  const parsed = parseIsoDate(date);
  if (!parsed) return date;
  return format(new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()), "EEE, MMM d");
}

// Formatted in the user's health timezone on both server and client, so the
// server-rendered time never differs from the hydrated one.
function timeLabel(iso: string, timeZone: string | null): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}

export function WaterLogList({
  groups,
  today,
  timeZone,
  rangeLabel,
}: {
  groups: WaterDayGroup[];
  today: string;
  timeZone: string | null;
  rangeLabel: string;
}) {
  const [editing, setEditing] = React.useState<WaterEntryRow | null>(null);
  const count = groups.reduce((sum, group) => sum + group.entries.length, 0);
  // `?entry=<id>` opens that drink's editor when it's in the range (spec 9
  // HT-ADD-06); closing removes the param.
  const [entryParam, clearEntryParam] = useHealthDeepLink("entry");
  const linked = entryParam
    ? (groups.flatMap((group) => group.entries).find((entry) => entry.id === entryParam) ?? null)
    : null;
  const editorEntry = editing ?? linked;

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Log</CardTitle>
        <CardDescription>
          {count === 0 ? `Nothing logged · ${rangeLabel}.` : `${count} drink${count === 1 ? "" : "s"} · ${rangeLabel}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400">
              <GlassWater className="size-5" />
            </span>
            <p className="text-sm font-medium">No water logged yet</p>
            <p className="max-w-xs text-xs text-muted-foreground">Tap an amount to log your first drink.</p>
            <WaterPresetButtons size="compact" className="w-full max-w-xs" />
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.date} aria-labelledby={`water-day-${group.date}`} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 border-b pb-1.5">
                <h3 id={`water-day-${group.date}`} className="text-sm font-semibold">
                  {dayHeading(group.date, today)}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">{formatMl(group.totalMl)}</span>
              </div>
              <ul className="divide-y">
                {group.entries.map((entry) => (
                  <WaterLogRow key={entry.id} entry={entry} timeZone={timeZone} onEdit={setEditing} />
                ))}
              </ul>
            </section>
          ))
        )}
      </CardContent>
      <WaterEditDialog
        entry={editorEntry}
        open={editorEntry !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          if (entryParam) clearEntryParam();
        }}
      />
    </Card>
  );
}

function WaterLogRow({
  entry,
  timeZone,
  onEdit,
}: {
  entry: WaterEntryRow;
  timeZone: string | null;
  onEdit: (entry: WaterEntryRow) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [hidden, setHidden] = React.useState(false);
  const amount = formatMl(entry.amountMl);

  function remove() {
    startTransition(async () => {
      try {
        const result = await deleteWater(entry.id);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setHidden(true);
        const { undoToken } = result.data;
        toast.success(HEALTH_FEEDBACK.entryDeleted, {
          description: amount,
          duration: HEALTH_LIMITS.water.undoSeconds * 1000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                const restored = await restoreWater(undoToken);
                if (!restored.ok) {
                  toast.error(restored.message);
                  return;
                }
                setHidden(false);
                toast.success(HEALTH_FEEDBACK.entryRestored, { description: amount });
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
    <li className={cn("flex items-center gap-3 py-2", pending && "opacity-60")}>
      <time dateTime={entry.loggedAt} className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">
        {timeLabel(entry.loggedAt, timeZone)}
      </time>
      <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium tabular-nums">
        <GlassWater className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
        {amount}
      </p>
      <div className="flex shrink-0 items-center">
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${amount}`} onClick={() => onEdit(entry)}>
          <Pencil />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${amount}`} onClick={remove} disabled={pending}>
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

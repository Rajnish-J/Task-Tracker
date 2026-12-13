"use client";

import * as React from "react";
import { Pencil } from "lucide-react";

import { ActivityEditDialog } from "@/components/health/activity-log-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ACTIVITY_TYPE_LABELS, INTENSITY_LABELS } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";

// The entries behind a steps or workouts page (spec 7 HT-ACT-03/04): one row
// per logged walk or workout, newest first, each with edit. "steps" leads
// with the step count; "workouts" with the type, intensity and burn.

export type ActivityTableVariant = "steps" | "workouts";

const stepsFormat = new Intl.NumberFormat("en-US");

export function ActivityEntriesTable({
  entries,
  variant,
  today,
  burnWeight,
}: {
  entries: ActivityEntryRow[];
  variant: ActivityTableVariant;
  today: string;
  burnWeight: BurnWeight;
}) {
  const [editing, setEditing] = React.useState<ActivityEntryRow | null>(null);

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
              <EntryRow key={entry.id} entry={entry} variant={variant} today={today} onEdit={setEditing} />
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
      <ActivityEditDialog
        entry={editing}
        today={today}
        burnWeight={burnWeight}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </>
  );
}

function EntryRow({
  entry,
  variant,
  today,
  onEdit,
}: {
  entry: ActivityEntryRow;
  variant: ActivityTableVariant;
  today: string;
  onEdit: (entry: ActivityEntryRow) => void;
}) {
  const label = describeActivity(entry);
  const date = entry.logDate === today ? "Today" : formatIsoDate(entry.logDate, { withYear: true });

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        {date}
        {variant === "steps" && entry.type !== "walking" ? (
          <span className="ml-1.5 text-xs text-muted-foreground">· {ACTIVITY_TYPE_LABELS[entry.type]}</span>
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
        </div>
      </TableCell>
    </TableRow>
  );
}

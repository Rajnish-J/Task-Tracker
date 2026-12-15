"use client";

import * as React from "react";
import { MoreHorizontal, Pause, Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteRule, pauseRule, resumeRule } from "@/app/finance-actions";
import { useRuleDialog } from "@/components/finance/recurring/rule-dialog-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RECURRING_MODE_LABELS, type RecurringMode } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth } from "@/lib/finance/month";
import type { RecurringRuleView, RuleRow } from "@/lib/finance/recurring-queries";
import { scheduleLabel } from "@/lib/finance/recurring";
import { cn } from "@/lib/utils";

export function ruleLabel(rule: RecurringRuleView): string {
  if (rule.description) return rule.description;
  if (rule.kind === "transfer") return `Transfer to ${rule.toAccountName ?? "account"}`;
  return rule.categoryName ?? "Recurring item";
}

const STATUS_STYLE: Record<RuleRow["status"], string> = {
  active: "text-emerald-700 dark:text-emerald-400",
  paused: "text-amber-700 dark:text-amber-400",
  ended: "text-muted-foreground",
};

function RuleActions({ rule }: { rule: RuleRow }) {
  const { openEdit } = useRuleDialog();
  const [pending, startTransition] = React.useTransition();
  const [confirming, setConfirming] = React.useState(false);
  const label = ruleLabel(rule);

  function run(action: () => ReturnType<typeof pauseRule>, done: string) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(done);
      else toast.error(result.message);
      setConfirming(false);
    });
  }

  if (confirming) {
    return (
      <span className="flex items-center justify-end gap-1.5 text-sm">
        Delete?
        <Button
          size="sm"
          variant="destructive"
          disabled={pending}
          onClick={() => run(() => deleteRule({ id: rule.id }), `${label} deleted. Posted transactions are kept.`)}
        >
          {pending ? "Deleting…" : "Delete"}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
          Keep
        </Button>
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${label}`}
        disabled={pending}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onClick={() => openEdit(rule)}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        {rule.paused ? (
          <DropdownMenuItem onClick={() => run(() => resumeRule({ id: rule.id }), `${label} resumed`)}>
            <Play />
            Resume
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => run(() => pauseRule({ id: rule.id }), `${label} paused`)}>
            <Pause />
            Pause
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The Rules card (spec 9 FT-RECUR-01): every rule with its schedule, mode,
// next due date and status, and "+ New rule".
export function RulesTable({ rules }: { rules: RuleRow[] }) {
  const { openCreate } = useRuleDialog();

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Rules</CardTitle>
        <CardAction>
          <Button size="sm" onClick={() => openCreate()}>
            <Plus />
            New rule
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {rules.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Repeat className="size-6 text-muted-foreground" aria-hidden />
            <p className="font-medium">No recurring items yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Add salary, subscriptions and bills once, and post them each month in a tap.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Next due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((rule) => (
                <TableRow key={rule.id} className={cn(rule.status !== "active" && "text-muted-foreground")}>
                  <TableCell className="max-w-48 truncate font-medium">
                    <span aria-hidden className="mr-1.5">
                      {rule.categoryIcon ?? "🔁"}
                    </span>
                    {ruleLabel(rule)}
                  </TableCell>
                  <TableCell>{rule.kind === "transfer" ? "Transfer" : (rule.categoryName ?? "—")}</TableCell>
                  <TableCell>
                    {rule.kind === "transfer" ? `${rule.accountName} → ${rule.toAccountName ?? "account"}` : rule.accountName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rule.kind === "income" ? "+" : ""}
                    {formatMoney(rule.amountMinor)}
                  </TableCell>
                  <TableCell>{scheduleLabel(rule.dayOfMonth)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{RECURRING_MODE_LABELS[rule.mode as RecurringMode] ?? rule.mode}</Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">{rule.nextDue ? formatDayMonth(rule.nextDue) : "—"}</TableCell>
                  <TableCell className={cn("capitalize", STATUS_STYLE[rule.status])}>{rule.status}</TableCell>
                  <TableCell className="text-right">
                    <RuleActions rule={rule} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

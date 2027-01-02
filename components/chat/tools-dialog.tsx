"use client";

import * as React from "react";
import {
  BookOpen,
  ChartPie,
  ChevronRight,
  Columns3,
  FolderKanban,
  FolderTree,
  HeartPulse,
  ListChecks,
  ReceiptIndianRupee,
  SquareCheckBig,
  Target,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { TrackerNotice } from "@/components/chat/tracker-notice";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useTrackerConsent } from "@/hooks/use-chat-preferences";
import {
  CATEGORY_ICONS,
  CONSENT_TRACKERS,
  TRACKER_CATALOGS,
  TRACKER_LABELS,
  TRACKER_TOOL_NAMES,
  TRACKERS,
  type ToolMeta,
  type Tracker,
} from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  BookOpen,
  FolderTree,
  FolderKanban,
  Columns3,
  ListChecks,
  SquareCheckBig,
  HeartPulse,
  Utensils,
  Target,
  ChartPie,
  ReceiptIndianRupee,
  Wallet,
};

type ToolsDialogProps = {
  disabledTools: Set<string>;
  onToggleTool: (name: string, enabled: boolean) => void;
  onToggleTools: (names: string[], enabled: boolean) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

// One tracker's tools. The switch of Health and Finance is the user's
// permission to send that data to the AI at all; the switches below it choose
// what the assistant may do with it.
function TrackerSection({
  tracker,
  disabledTools,
  onToggleTool,
  onToggleTools,
}: { tracker: Tracker } & Pick<ToolsDialogProps, "disabledTools" | "onToggleTool" | "onToggleTools">) {
  const { trackers, setAllowed } = useTrackerConsent();
  const [asking, setAsking] = React.useState(false);
  const needsConsent = CONSENT_TRACKERS.find((name) => name === tracker);
  const allowed = !needsConsent || trackers.includes(needsConsent);
  const names = TRACKER_TOOL_NAMES[tracker];
  const enabledCount = names.filter((name) => !disabledTools.has(name)).length;
  const label = TRACKER_LABELS[tracker];

  return (
    <section aria-label={label} className="pb-3">
      <div className="flex items-center gap-2 border-b px-1.5 pb-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {allowed ? `${enabledCount} of ${names.length} on` : "Not allowed"}
        </span>
        <Switch
          className="ml-auto"
          checked={needsConsent ? allowed : enabledCount === names.length}
          onCheckedChange={(checked) => {
            if (!needsConsent) onToggleTools(names, checked);
            else if (checked) setAsking(true);
            else void setAllowed(needsConsent, false);
          }}
          aria-label={needsConsent ? `Let the assistant use ${label}` : `Toggle all ${label} tools`}
        />
      </div>
      {needsConsent && !allowed ? (
        asking ? (
          <TrackerNotice
            className="mt-2"
            tracker={needsConsent}
            onAllowed={() => setAsking(false)}
            onDecline={() => setAsking(false)}
          />
        ) : null
      ) : (
        <div className="space-y-0.5 pt-1">
          {TRACKER_CATALOGS[tracker].map((group) => (
            <CategoryRow
              key={group.category}
              category={group.category}
              tools={group.tools}
              disabledTools={disabledTools}
              onToggleTool={onToggleTool}
              onToggleTools={onToggleTools}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function CategoryRow({
  category,
  tools,
  disabledTools,
  onToggleTool,
  onToggleTools,
}: {
  category: string;
  tools: ToolMeta[];
  disabledTools: Set<string>;
  onToggleTool: (name: string, enabled: boolean) => void;
  onToggleTools: (names: string[], enabled: boolean) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const names = tools.map((tool) => tool.name);
  const enabledCount = names.filter((name) => !disabledTools.has(name)).length;
  const allEnabled = enabledCount === names.length;
  const Icon = ICONS[CATEGORY_ICONS[category] ?? ""] ?? Wrench;

  return (
    <div className="rounded-lg border border-transparent transition-colors hover:border-border/60">
      <div className="flex items-center gap-2 px-1.5 py-1.5">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          aria-expanded={expanded}
        >
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              expanded && "rotate-90",
            )}
          />
          <Icon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{category.replace(/^(Health|Finance): (.)/, (_, _tracker, first: string) => first.toUpperCase())}</span>
          <span
            className={cn(
              "shrink-0 text-xs tabular-nums",
              allEnabled ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {enabledCount}/{names.length}
          </span>
        </button>
        <Switch
          checked={allEnabled}
          onCheckedChange={(checked) => onToggleTools(names, checked)}
          aria-label={`Toggle all ${category} tools`}
        />
      </div>

      {expanded ? (
        <div className="space-y-0.5 pb-2 pl-9">
          {tools.map((tool) => (
            <div key={tool.name} className="flex items-center gap-3 py-1 pr-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{tool.label}</p>
                <p className="truncate text-xs text-muted-foreground">{tool.blurb}</p>
              </div>
              <Switch
                size="sm"
                checked={!disabledTools.has(tool.name)}
                onCheckedChange={(checked) => onToggleTool(tool.name, checked)}
                aria-label={tool.label}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// The tools surface: what the assistant is allowed to call.
export function ToolsDialog({
  disabledTools,
  onToggleTool,
  onToggleTools,
  open,
  onOpenChange,
}: ToolsDialogProps) {
  const { trackers } = useTrackerConsent();
  const enabledCount = TRACKERS.filter((tracker) => tracker === "tasks" || trackers.includes(tracker))
    .flatMap((tracker) => TRACKER_TOOL_NAMES[tracker])
    .filter((name) => !disabledTools.has(name)).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 rounded-lg px-2.5 text-muted-foreground"
          />
        }
      >
        <Wrench className="size-3.5" />
        <span className="text-xs">Tools</span>
        <Badge variant="secondary" className="px-1.5 text-[10px]">
          {enabledCount}
        </Badge>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>Tools</DialogTitle>
          <DialogDescription>
            Choose which trackers the assistant may use, and what it may do in each.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea viewportClassName="max-h-[70svh]">
          <div className="pr-8">
            {TRACKERS.map((tracker) => (
              <TrackerSection
                key={tracker}
                tracker={tracker}
                disabledTools={disabledTools}
                onToggleTool={onToggleTool}
                onToggleTools={onToggleTools}
              />
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

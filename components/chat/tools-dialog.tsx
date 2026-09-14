"use client";

import * as React from "react";
import {
  BookOpen,
  ChevronRight,
  Columns3,
  FolderKanban,
  FolderTree,
  ListChecks,
  SquareCheckBig,
  Wrench,
  type LucideIcon,
} from "lucide-react";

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
import { CATEGORY_ICONS, TOOL_CATALOG, type ToolMeta } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  BookOpen,
  FolderTree,
  FolderKanban,
  Columns3,
  ListChecks,
  SquareCheckBig,
};

const TOTAL_TOOLS = TOOL_CATALOG.reduce((sum, group) => sum + group.tools.length, 0);

type ToolsDialogProps = {
  disabledTools: Set<string>;
  onToggleTool: (name: string, enabled: boolean) => void;
  onToggleTools: (names: string[], enabled: boolean) => void;
  autoSelect: boolean;
  onAutoSelectChange: (next: boolean) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function SectionHeader({
  title,
  count,
  detail,
}: {
  title: string;
  count: number;
  detail?: string;
}) {
  return (
    <div className="flex items-baseline gap-2 px-1 pb-2">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </span>
      <span className="text-xs font-semibold tabular-nums">{count}</span>
      {detail ? <span className="text-xs text-muted-foreground">{detail}</span> : null}
    </div>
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
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{category}</span>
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

// The tools surface: what the assistant is allowed to call, and whether it
// narrows that list per message.
export function ToolsDialog({
  disabledTools,
  onToggleTool,
  onToggleTools,
  autoSelect,
  onAutoSelectChange,
  open,
  onOpenChange,
}: ToolsDialogProps) {
  const enabledCount = TOTAL_TOOLS - disabledTools.size;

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
            Choose which tools the assistant may call on your boards.
          </DialogDescription>
        </DialogHeader>

        <div className="thin-scrollbar max-h-[70svh] overflow-y-auto">
          <section>
            <SectionHeader title="Tools" count={enabledCount} detail={`of ${TOTAL_TOOLS} enabled`} />

            <div className="flex items-start gap-3 rounded-lg px-1.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Auto-select tools</p>
                <p className="text-xs text-muted-foreground">
                  The assistant picks what each message needs, from the tools enabled here.
                </p>
              </div>
              <Switch
                checked={autoSelect}
                onCheckedChange={onAutoSelectChange}
                aria-label="Auto-select tools"
              />
            </div>

            <div className="mt-1 space-y-0.5 border-t pt-2">
              {TOOL_CATALOG.map((group) => (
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
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

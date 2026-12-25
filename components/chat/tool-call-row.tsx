"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import type { ToolCallView } from "@/components/chat/types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatToolSignature, toolMetaFor } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

function StatusDot({ state }: { state: ToolCallView["state"] }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        state === "running" && "animate-pulse bg-primary",
        state === "ok" && "bg-muted-foreground/60",
        state === "error" && "bg-destructive",
      )}
    />
  );
}

function Pane({
  label,
  trailing,
  children,
}: {
  label: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 px-1 pb-1">
        <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </span>
        {trailing}
      </div>
      <ScrollArea className="rounded-md bg-muted/50" viewportClassName="max-h-56">
        <pre className="px-2.5 py-2 font-mono text-[11px] leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {children}
        </pre>
      </ScrollArea>
    </div>
  );
}

// One tool call as a collapsible monospace row: the call signature collapsed,
// its arguments and result expanded.
export const ToolCallRow = React.memo(function ToolCallRow({ call }: { call: ToolCallView }) {
  const [open, setOpen] = React.useState(false);
  const meta = toolMetaFor(call.name);
  const signature = formatToolSignature(call.name, call.args);
  const hasArgs = Object.keys(call.args).length > 0;

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        className={cn(
          "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent/60",
          call.state === "error" && "text-destructive",
        )}
      >
        <StatusDot state={call.state} />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {signature}
        </span>
        {call.state === "running" && meta ? (
          <span className="shrink-0 text-[11px] text-muted-foreground">{meta.activity}</span>
        ) : null}
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-2 px-1.5 pt-1.5 pb-2">
          {meta ? <p className="px-1 text-[11px] text-muted-foreground">{meta.blurb}</p> : null}

          {hasArgs ? (
            <Pane
              label="Arguments"
              trailing={
                call.argsTruncated ? (
                  <span className="text-[10px] text-muted-foreground">shortened</span>
                ) : null
              }
            >
              {JSON.stringify(call.args, null, 2)}
            </Pane>
          ) : null}

          {call.state === "running" ? (
            <p className="px-1 text-[11px] text-muted-foreground">Running…</p>
          ) : (
            <Pane
              label={call.state === "error" ? "Error" : "Result"}
              trailing={
                <span className="text-[10px] text-muted-foreground">
                  {[
                    call.durationMs !== null ? `${call.durationMs} ms` : null,
                    call.resultTruncated ? "shortened" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              }
            >
              {call.result || "No result recorded."}
            </Pane>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
});

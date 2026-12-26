"use client";

import * as React from "react";
import Link from "next/link";
import { Check, ChevronDown, CircleAlert, Clock, Loader2 } from "lucide-react";

import type { ToolCallView } from "@/components/chat/types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { actionState, describeAction } from "@/lib/ai/action-text";
import { toolMetaFor } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

// A shape for each state, so that colour is not the only difference.
function StateIcon({ call }: { call: ToolCallView }) {
  const state = actionState(call);
  const Icon = { Running: Loader2, Done: Check, Failed: CircleAlert, "Waiting for you": Clock }[state];
  return (
    <>
      <Icon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0",
          state === "Failed" ? "text-destructive" : "text-muted-foreground",
          state === "Running" && "animate-spin text-primary",
        )}
      />
      <span className="sr-only">{state}: </span>
    </>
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

// One action as a line in plain words, with a link to what it touched. The
// technical details (tool, arguments, result) are behind a click.
export const ToolCallRow = React.memo(function ToolCallRow({ call }: { call: ToolCallView }) {
  const [open, setOpen] = React.useState(false);
  const meta = toolMetaFor(call.name);
  const { text, path } = describeAction(call);
  const hasArgs = Object.keys(call.args).length > 0;

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="flex items-center gap-1">
        <CollapsibleTrigger
          title="Show details"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent/60"
        >
          <StateIcon call={call} />
          <span
            className={cn(
              "min-w-0 truncate text-xs",
              call.state === "error" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {text}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        {path ? (
          <Link
            href={path}
            aria-label={`Open ${text}`}
            className="shrink-0 rounded-md px-1.5 py-1 text-xs font-medium underline-offset-2 hover:underline"
          >
            Open
          </Link>
        ) : null}
      </div>
      <CollapsibleContent>
        <div className="space-y-2 px-1.5 pt-1.5 pb-2">
          <p className="px-1 text-[11px] text-muted-foreground">
            {meta ? `${meta.blurb} ` : null}
            <code className="font-mono">{call.name}</code>
          </p>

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

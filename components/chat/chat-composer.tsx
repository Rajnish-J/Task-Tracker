"use client";

import * as React from "react";
import { ArrowUp, Loader2, Sparkles, Square } from "lucide-react";

import { ModelPicker } from "@/components/chat/model-picker";
import { ToolsDialog } from "@/components/chat/tools-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_MESSAGE_CHARS, MESSAGE_COUNT_FROM } from "@/lib/ai/limits";
import { cn } from "@/lib/utils";

export type ComposerSettings = {
  disabledTools: Set<string>;
  onToggleTool: (name: string, enabled: boolean) => void;
  onToggleTools: (names: string[], enabled: boolean) => void;
  autoSelect: boolean;
  onAutoSelectChange: (next: boolean) => void;
  model: string;
  onModelChange: (id: string) => void;
  // The typed text, held by useChat so it outlives this component.
  draft: string;
  onDraftChange: (text: string) => void;
  // True while a saved chat is still loading: typing works, sending does not.
  sendBlocked?: boolean;
};

type ChatComposerProps = ComposerSettings & {
  onSubmit: (text: string) => void;
  onStop?: () => void;
  isStreaming?: boolean;
  placeholder?: string;
  // "hero" is the tall empty-state card; "inline" is the compact bar that sits
  // under a conversation.
  size?: "hero" | "inline";
  className?: string;
};

export type ChatComposerHandle = { setDraft: (text: string) => void };

export const ChatComposer = React.forwardRef<ChatComposerHandle, ChatComposerProps>(
  function ChatComposer(
    {
      onSubmit,
      onStop,
      isStreaming = false,
      placeholder = "Ask anything about your workspace…",
      size = "inline",
      className,
      disabledTools,
      onToggleTool,
      onToggleTools,
      autoSelect,
      onAutoSelectChange,
      model,
      onModelChange,
      sendBlocked = false,
      draft,
      onDraftChange,
    },
    ref,
  ) {
    const [toolsOpen, setToolsOpen] = React.useState(false);
    const [modelOpen, setModelOpen] = React.useState(false);
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);
    const hero = size === "hero";

    React.useImperativeHandle(ref, () => ({
      setDraft: (text: string) => {
        onDraftChange(text);
        textareaRef.current?.focus();
      },
    }));

    const submit = () => {
      const text = draft.trim();
      if (!text || isStreaming || sendBlocked) return;
      // Not cleared here: useChat does that once the server accepts the message.
      onSubmit(text);
    };

    return (
      <div
        className={cn(
          "bg-background focus-within:ring-1 focus-within:ring-ring",
          hero ? "rounded-2xl border p-3 shadow-sm" : "rounded-xl border p-2",
          className,
        )}
      >
        <Textarea
          ref={textareaRef}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          rows={hero ? 2 : 1}
          className={cn(
            "resize-none border-0 bg-transparent shadow-none focus-visible:ring-0",
            hero ? "p-2 text-base" : "max-h-48 min-h-9 p-1.5",
          )}
        />

        {draft.length >= MESSAGE_COUNT_FROM ? (
          <p
            className={cn(
              "px-1.5 text-right text-xs",
              draft.trim().length > MAX_MESSAGE_CHARS ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {draft.length.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()}
          </p>
        ) : null}

        {/* min-w-0 lets the model chip's label truncate rather than pushing the
            send button off the edge in the narrow floating widget. */}
        <div className="flex min-w-0 items-center gap-1 pt-1.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={autoSelect}
                  onClick={() => onAutoSelectChange(!autoSelect)}
                  className={cn(
                    "h-8 gap-1.5 rounded-lg px-2.5",
                    autoSelect ? "text-foreground" : "text-muted-foreground",
                  )}
                />
              }
            >
              <Sparkles className={cn("size-3.5", autoSelect && "text-primary")} />
              <span className="text-xs">Auto</span>
            </TooltipTrigger>
            <TooltipContent>
              {autoSelect
                ? "Picking the tools each message needs"
                : "Sending every enabled tool"}
            </TooltipContent>
          </Tooltip>

          <ToolsDialog
            open={toolsOpen}
            onOpenChange={setToolsOpen}
            disabledTools={disabledTools}
            onToggleTool={onToggleTool}
            onToggleTools={onToggleTools}
            autoSelect={autoSelect}
            onAutoSelectChange={onAutoSelectChange}
          />

          <ModelPicker
            model={model}
            onModelChange={onModelChange}
            open={modelOpen}
            onOpenChange={setModelOpen}
          />

          <div className="ml-auto shrink-0 pl-1">
            {isStreaming && onStop ? (
              <Button
                size="icon-sm"
                variant="secondary"
                onClick={onStop}
                aria-label="Stop generating"
                className="rounded-full"
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                size="icon-sm"
                onClick={submit}
                disabled={!draft.trim() || isStreaming || sendBlocked}
                aria-label="Send message"
                className="rounded-full"
              >
                {isStreaming ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowUp className="size-4" />
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  },
);

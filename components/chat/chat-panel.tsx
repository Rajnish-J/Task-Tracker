"use client";

import * as React from "react";
import { ArrowDown, Check, CircleAlert, Copy, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ApprovalCard, type Decide } from "@/components/chat/approval-card";
import {
  ChatComposer,
  type ChatComposerHandle,
  type ComposerSettings,
} from "@/components/chat/chat-composer";
import { Markdown } from "@/components/chat/markdown";
import { TaskCards } from "@/components/chat/task-cards";
import { TrackerNotice } from "@/components/chat/tracker-notice";
import { TransactionCards } from "@/components/chat/transaction-cards";
import { ToolCallRow } from "@/components/chat/tool-call-row";
import type { ChatMessageView, ToolCallView } from "@/components/chat/types";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  allowanceText,
  alreadyDoneText,
  backupText,
  busyText,
  replyPieces,
  secondsLeft,
  trackerAsked,
  wasCutShort,
} from "@/lib/ai/client/messages";
import { foundTasks } from "@/lib/ai/found-tasks";
import { foundTransactions } from "@/lib/ai/found-transactions";
import { TRACKER_LABELS } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

// How close to the bottom the user must be for the view to keep following a
// streaming reply.
const SNAP_TO_BOTTOM_PX = 80;

function Found({ call }: { call: ToolCallView }) {
  const found = React.useMemo(() => foundTasks(call), [call]);
  const money = React.useMemo(() => foundTransactions(call), [call]);
  if (money) return <TransactionCards {...money} />;
  return found ? <TaskCards {...found} /> : null;
}

// The assistant needed a tracker the user has not allowed. Allowing it carries
// on with what was asked.
function AskTracker({
  call,
  busy,
  onContinue,
}: {
  call: ToolCallView;
  busy: boolean;
  onContinue: (text: string) => void;
}) {
  const [declined, setDeclined] = React.useState(false);
  const tracker = trackerAsked(call);
  if (!tracker || declined) return null;
  return (
    <TrackerNotice
      className="mx-1.5"
      tracker={tracker}
      disabled={busy}
      onAllowed={() =>
        onContinue(`I have allowed ${TRACKER_LABELS[tracker]}. Please do the part of my request that was waiting for it.`)
      }
      onDecline={() => setDeclined(true)}
    />
  );
}

// Counts down a wait for a busy AI, then goes back to "Thinking…".
function Progress({ until, thinking }: { until?: number; thinking: boolean }) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [until]);

  const seconds = secondsLeft(until, now);
  if (!seconds && !thinking) return null;
  return (
    <p role="status" className="animate-pulse px-1.5 pt-1 text-sm text-muted-foreground">
      {seconds ? busyText(seconds) : "Thinking…"}
    </p>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      // As written: lists and tables stay readable as plain text.
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.error("Could not copy. Select the text and copy it instead.");
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 gap-1.5 px-1.5 text-xs text-muted-foreground"
      onClick={() => void copy()}
    >
      <Icon aria-hidden className="size-3.5" />
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </Button>
  );
}

// Offered where a reply stopped or failed. Says first what will not run again.
function RetryRow({ message, onAgain }: { message: ChatMessageView; onAgain: () => void }) {
  const done = alreadyDoneText(message);
  return (
    <div className="flex flex-wrap items-center gap-2 px-1.5 text-xs text-muted-foreground">
      <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={onAgain}>
        <RotateCcw aria-hidden className="size-3.5" />
        Retry
      </Button>
      {done ? <span>{done}</span> : null}
    </div>
  );
}

// Memoized: a paced stream re-renders on every word, and updateAssistant keeps
// object identity for untouched messages, so only the streaming bubble repaints.
const MessageBubble = React.memo(function MessageBubble({
  message,
  streaming,
  busy,
  onDecide,
  onContinue,
  onAgain,
}: {
  message: ChatMessageView;
  streaming: boolean;
  // Some reply in this chat is being written.
  busy: boolean;
  onDecide: Decide;
  // Given on the last message.
  onContinue?: (text: string) => void;
  // Given on the last message when its reply was cut short.
  onAgain?: () => void;
}) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1">
        <div
          data-role="user"
          className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm wrap-anywhere whitespace-pre-wrap text-primary-foreground"
        >
          {message.text}
        </div>
        {message.unanswered ? (
          <span className="text-xs text-muted-foreground">Not answered</span>
        ) : null}
        {message.error ? <span className="text-xs text-destructive">{message.error}</span> : null}
        {onAgain ? <RetryRow message={message} onAgain={onAgain} /> : null}
      </div>
    );
  }

  const pieces = replyPieces(message);
  const last = pieces.at(-1);
  // Nothing yet, or an action has ended and the next words are not here.
  const thinking = streaming && (!last || (last.type === "tool" && last.call.state !== "running"));

  return (
    <div data-role="assistant" className="flex gap-2.5">
      <div className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Sparkles className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
        {pieces.map((piece, index) =>
          piece.type === "tool" ? (
            <React.Fragment key={piece.call.id}>
              <ToolCallRow call={piece.call} />
              <Found call={piece.call} />
              {onContinue ? (
                <AskTracker call={piece.call} busy={streaming || busy} onContinue={onContinue} />
              ) : null}
              {piece.call.approval ? (
                <ApprovalCard approval={piece.call.approval} disabled={busy} onDecide={onDecide} />
              ) : null}
            </React.Fragment>
          ) : (
            <div key={`text-${index}`} className="px-1.5 pt-1 text-sm leading-relaxed">
              <Markdown text={piece.text} />
              {streaming && index === pieces.length - 1 ? (
                <span className="ml-0.5 inline-block h-4 w-[2px] animate-pulse rounded-full bg-foreground/70 align-text-bottom" />
              ) : null}
            </div>
          ),
        )}
        {/* The model reasons for a second or two before the first token; an
            empty bubble with a caret reads as frozen. */}
        {streaming ? <Progress key={message.waitingUntil ?? 0} until={message.waitingUntil} thinking={thinking} /> : null}
        {message.answeredBy ? (
          <p className="px-1.5 text-xs text-muted-foreground">{backupText(message.answeredBy)}</p>
        ) : null}
        {message.allowance ? (
          <p className="px-1.5 text-xs text-muted-foreground">{allowanceText(message.allowance)}</p>
        ) : null}
        {message.error ? (
          <p className="px-1.5 text-xs whitespace-pre-line text-destructive">{message.error}</p>
        ) : message.status === "stopped" ? (
          <p className="px-1.5 text-xs text-muted-foreground">Stopped</p>
        ) : null}
        {onAgain ? <RetryRow message={message} onAgain={onAgain} /> : null}
        {message.text && !streaming ? <CopyButton text={message.text} /> : null}
      </div>
    </div>
  );
});

type ChatPanelProps = ComposerSettings & {
  messages: ChatMessageView[];
  isStreaming: boolean;
  isLoading?: boolean;
  error: string | null;
  onSend: (text: string) => void;
  onStop?: () => void;
  // Given while a message that lost its connection can be retried.
  onRetry?: () => void;
  // Asks again for the last message after its reply stopped or failed.
  onAgain?: () => void;
  onDecide: Decide;
  placeholder?: string;
  emptyState?: React.ReactNode;
  // Lets the caller prefill the composer — used by the widget's quick-start
  // buttons, which fill in a sentence rather than sending a half-written one.
  composerRef?: React.Ref<ChatComposerHandle>;
  className?: string;
};

// The shared conversation surface used by both the /chat page and the floating
// widget: scrollable message list + composer.
export function ChatPanel({
  messages,
  isStreaming,
  isLoading,
  error,
  onSend,
  onStop,
  onRetry,
  onAgain,
  onDecide,
  placeholder = "Ask about your workspace…",
  emptyState,
  composerRef,
  className,
  ...settings
}: ChatPanelProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  // Tracked from real scroll events rather than measured in the effect: by the
  // time the effect runs the new content is already in the DOM, so "distance
  // from the bottom" would always read as far. Mirrored into state so the
  // jump-to-latest pill can render off it.
  const stickToBottomRef = React.useRef(true);
  const [atBottom, setAtBottom] = React.useState(true);
  const lastTopRef = React.useRef(0);

  // Any move up lets go, however small. Waiting for it to pass the snap distance,
  // or for its scroll event, lets the next word of a reply pull the view back.
  const readPosition = React.useCallback((node: HTMLDivElement) => {
    const left = node.scrollHeight - node.scrollTop - node.clientHeight;
    const movedUp = node.scrollTop < lastTopRef.current - 1;
    lastTopRef.current = node.scrollTop;
    return left <= 1 || (!movedUp && (left < SNAP_TO_BOTTOM_PX || stickToBottomRef.current));
  }, []);

  const scrollToBottom = React.useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    stickToBottomRef.current = true;
    setAtBottom(true);
  }, []);

  React.useEffect(() => {
    const node = scrollRef.current;
    if (!node || !stickToBottomRef.current) return;
    // Moved up, but its scroll event has not arrived yet.
    if (node.scrollTop < lastTopRef.current - 1 && !readPosition(node)) {
      stickToBottomRef.current = false;
      return;
    }
    node.scrollTop = node.scrollHeight;
    lastTopRef.current = node.scrollTop;
  }, [messages, isStreaming, readPosition]);

  const lastMessage = messages[messages.length - 1];

  // Kept the same between renders, so that finished replies do not repaint.
  const sendRef = React.useRef(onSend);
  React.useEffect(() => {
    sendRef.current = onSend;
  });
  const onContinue = React.useCallback((text: string) => sendRef.current(text), []);

  // Read out once, when a reply is over: the whole of it, not word by word.
  const [spoken, setSpoken] = React.useState({ streaming: isStreaming, text: "" });
  if (spoken.streaming !== isStreaming) {
    const said = lastMessage?.role === "assistant" ? (lastMessage.error ?? lastMessage.text) : "";
    setSpoken({ streaming: isStreaming, text: isStreaming || !said ? "" : `Assistant: ${said}` });
  }

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <ScrollArea
        className="min-h-0 flex-1"
        viewportRef={scrollRef}
        viewportClassName="px-4 py-4"
        onViewportScroll={(event) => {
          const stuck = readPosition(event.currentTarget);
          stickToBottomRef.current = stuck;
          setAtBottom(stuck);
        }}
      >
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> Loading conversation…
          </div>
        ) : messages.length === 0 ? (
          emptyState ?? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <Sparkles className="size-5" />
              <p>Ask me to create, update or move tasks on your boards.</p>
            </div>
          )
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-4">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                streaming={isStreaming && message === lastMessage && message.role === "assistant"}
                // Only replies with a card repaint when a reply starts or ends.
                busy={isStreaming && message.toolCalls.some((call) => call.approval)}
                onDecide={onDecide}
                onContinue={message === lastMessage ? onContinue : undefined}
                onAgain={
                  message === lastMessage &&
                  !isStreaming &&
                  !onRetry &&
                  wasCutShort(message)
                    ? onAgain
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </ScrollArea>

      <p aria-live="polite" className="sr-only">
        {spoken.text}
      </p>

      {/* Not repeated when the reply it belongs to already shows it. */}
      {error && !messages.some((message) => message.error === error) ? (
        <div
          role="alert"
          className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <CircleAlert className="size-3.5 shrink-0" />
          <span>{error}</span>
          {onRetry ? (
            <Button size="sm" variant="outline" className="ml-auto h-7" onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="relative border-t p-3">
        {!atBottom && messages.length > 0 ? (
          <div className="pointer-events-none absolute inset-x-0 -top-5 flex justify-center">
            <Button
              size="sm"
              variant="secondary"
              onClick={scrollToBottom}
              className="pointer-events-auto h-8 gap-1.5 rounded-full px-3 shadow-md"
            >
              <ArrowDown className="size-3.5" />
              <span className="text-xs">Jump to latest</span>
            </Button>
          </div>
        ) : null}

        <ChatComposer
          {...settings}
          ref={composerRef}
          onSubmit={onSend}
          onStop={onStop}
          isStreaming={isStreaming}
          placeholder={placeholder}
          size="inline"
          className="mx-auto w-full max-w-3xl"
        />
      </div>
    </div>
  );
}

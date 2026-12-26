"use client";

import * as React from "react";
import { Check, ChevronDown, CircleAlert, Cpu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CHAT_PROVIDERS,
  MODEL_CATALOG,
  formatContextWindow,
  modelMetaFor,
  type ChatModelMeta,
  type ChatProviderId,
} from "@/lib/ai/model-catalog";
import { cn } from "@/lib/utils";

type ChatStatus = { providers: Record<ChatProviderId, boolean> };

function formatPrice(usdPerMTok: number) {
  return `$${usdPerMTok.toFixed(usdPerMTok < 1 ? 3 : 2).replace(/0+$/, "").replace(/\.$/, "")} /1M`;
}

function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  );
}

function DetailPane({ model, status }: { model: ChatModelMeta; status: ChatStatus | null }) {
  const provider = CHAT_PROVIDERS[model.provider];
  const configured = status?.providers[model.provider];
  return (
    <div className="min-w-0 flex-1 space-y-3 p-4">
      <p className="text-sm leading-relaxed">{model.description}</p>

      <p className="text-xs text-muted-foreground">
        Powered by {model.provider} · {formatContextWindow(model.contextWindow)}
      </p>

      {status ? (
        <p
          className={cn(
            "text-xs",
            configured ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
          )}
        >
          {configured ? "API key configured." : `No API key — set ${provider.envKey}.`}
        </p>
      ) : null}

      {model.supportsTools ? null : (
        <p className="flex items-start gap-1.5 text-xs text-destructive">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>Cannot use board tools — it can answer questions but not change anything.</span>
        </p>
      )}

      {model.notice ? (
        <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>{model.notice}</span>
        </p>
      ) : null}

      <div className="space-y-1 border-t pt-3">
        {model.freeTier ? <PriceRow label="Cost here" value="Free tier" /> : null}
        <PriceRow label="Input tokens" value={formatPrice(model.inputPricePerMTok)} />
        <PriceRow label="Output tokens" value={formatPrice(model.outputPricePerMTok)} />
        <p className="pt-1 text-[11px] text-muted-foreground">
          {model.freeTier ? "Paid list prices" : "List prices"} as of {provider.pricesAsOf}.
        </p>
      </div>
    </div>
  );
}

// The composer's model chip: a list of the models this app knows about, with a
// detail pane that follows whichever one you are pointing at.
export function ModelPicker({
  model,
  onModelChange,
  open,
  onOpenChange,
}: {
  model: string;
  onModelChange: (id: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [preview, setPreview] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<ChatStatus | null>(null);

  // Fetched once the picker is first opened rather than on mount: nothing above
  // needs it, and the composer must render without waiting for it.
  React.useEffect(() => {
    if (!open || status) return;
    let cancelled = false;
    void fetch("/api/chat/status")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: ChatStatus | null) => {
        if (!cancelled && payload) setStatus(payload);
      })
      .catch(() => {
        // Advisory only — the key-status line just stays hidden.
      });
    return () => {
      cancelled = true;
    };
  }, [open, status]);

  const selected = modelMetaFor(model) ?? MODEL_CATALOG[0];
  const shown = (preview ? modelMetaFor(preview) : null) ?? selected;

  const byProvider = React.useMemo(() => {
    const groups = new Map<string, ChatModelMeta[]>();
    for (const entry of MODEL_CATALOG) {
      groups.set(entry.provider, [...(groups.get(entry.provider) ?? []), entry]);
    }
    return [...groups];
  }, []);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            // Buttons do not shrink by default; this one gives way before Send moves.
            className="h-8 min-w-0 shrink gap-1.5 rounded-lg px-2.5 text-muted-foreground"
          />
        }
      >
        <Cpu className="size-3.5 shrink-0" />
        <span className="max-w-28 min-w-0 truncate text-xs">{selected.label}</span>
        <ChevronDown className="size-3 shrink-0" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(34rem,calc(100vw-2rem))] p-0"
        onMouseLeave={() => setPreview(null)}
      >
        <div className="flex flex-col sm:flex-row">
          <div className="shrink-0 border-b p-1.5 sm:w-48 sm:border-r sm:border-b-0">
            {byProvider.map(([provider, models]) => (
              <div key={provider}>
                <p className="px-2 py-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                  {provider}
                </p>
                {models.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onMouseEnter={() => setPreview(entry.id)}
                    onFocus={() => setPreview(entry.id)}
                    onClick={() => {
                      onModelChange(entry.id);
                      onOpenChange?.(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent",
                      shown.id === entry.id && "bg-accent",
                      !entry.supportsTools && "text-muted-foreground",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                    {entry.id === selected.id ? <Check className="size-3.5 shrink-0" /> : null}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <DetailPane model={shown} status={status} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ListFilter, MessageSquare, Plus, Search } from "lucide-react";

import { ConversationRowMenu } from "@/components/conversation-row-menu";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RecentConversation } from "@/lib/data";

// Windows offered by the Filter control, in days. Chats have no other
// dimension to filter on in this app — no folders, no project association —
// so recency is the one that can be made real rather than decorative.
const RANGES = [
  { value: "all", label: "All time", days: null },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
  { value: "90", label: "Last 90 days", days: 90 },
] as const;

type RangeValue = (typeof RANGES)[number]["value"];

export function ChatsView({ chats }: { chats: RecentConversation[] }) {
  const [query, setQuery] = React.useState("");
  // The cutoff is resolved when the range is picked rather than during render:
  // reading the clock while rendering is impure, and anchoring the window to
  // the moment of choosing also stops rows sliding out from under the user.
  const [filter, setFilter] = React.useState<{ range: RangeValue; cutoff: number | null }>({
    range: "all",
    cutoff: null,
  });

  const selectRange = (value: RangeValue) => {
    const days = RANGES.find((option) => option.value === value)?.days ?? null;
    setFilter({
      range: value,
      cutoff: days === null ? null : Date.now() - days * 24 * 60 * 60 * 1000,
    });
  };

  const visible = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return chats.filter((chat) => {
      if (needle && !chat.title.toLowerCase().includes(needle)) return false;
      if (filter.cutoff !== null && new Date(chat.updatedAt).getTime() < filter.cutoff) {
        return false;
      }
      return true;
    });
  }, [chats, query, filter.cutoff]);

  const activeRange = RANGES.find((option) => option.value === filter.range) ?? RANGES[0];

  return (
    // h-full + its own overflow-y-auto region, matching every other page
    // (dashboard-shell, settings-view, teams-view): the sidebar inset clamps to
    // the viewport, so a page taller than one screen must scroll itself rather
    // than growing the document — search/filter stay visible while the table
    // scrolls underneath, instead of scrolling away with it.
    <div className="flex h-full flex-1 flex-col overflow-hidden">
      <header className="shrink-0 space-y-3 border-b border-border/60 bg-background/80 px-4 py-4 backdrop-blur md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Chats</h1>
          <Button render={<Link href="/chat" />} className="gap-2">
            <Plus className="size-4" />
            New chat
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search chats…"
              aria-label="Search chats"
              className="pl-9"
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="gap-2" />}>
              <ListFilter className="size-4" />
              {activeRange.value === "all" ? "Filter" : activeRange.label}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuRadioGroup
                value={filter.range}
                onValueChange={(value) => selectRange(value as RangeValue)}
              >
                {RANGES.map((option) => (
                  <DropdownMenuRadioItem key={option.value} value={option.value}>
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1" viewportClassName="max-md:pb-(--dock-clearance)">
        <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6">
          {chats.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
              <MessageSquare className="size-6 text-muted-foreground" />
              <div>
                <p className="font-medium">No chats yet</p>
                <p className="text-sm text-muted-foreground">
                  Ask the assistant to create, update or move things on your boards.
                </p>
              </div>
              <Button render={<Link href="/chat" />} variant="outline">
                Start a chat
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Name</TableHead>
                    <TableHead className="w-40">Last updated</TableHead>
                    <TableHead className="w-16 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                        No chats match your search.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visible.map((chat) => (
                      <TableRow key={chat.id}>
                        <TableCell className="max-w-0">
                          <Link
                            href={`/chat/${chat.id}`}
                            className="block truncate font-medium hover:underline"
                          >
                            {chat.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                          {formatDistanceToNow(new Date(chat.updatedAt), { addSuffix: true })}
                        </TableCell>
                        <TableCell className="text-right">
                          <ConversationRowMenu conversation={chat} variant="inline" />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {chats.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              {visible.length} of {chats.length} {chats.length === 1 ? "chat" : "chats"}
            </p>
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}

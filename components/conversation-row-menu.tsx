"use client";

import * as React from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { chatPathOf } from "@/lib/ai/tool-catalog";

type ConversationRowMenuProps = {
  conversation: { id: string; title: string };
  // "sidebar" overlays the trigger on the nav row (which is a link, so the
  // button cannot be nested inside it); "inline" sits in normal flow, as in the
  // /chats table's Actions column.
  // "drawer" is the sidebar's look inside the /chat history drawer.
  variant?: "sidebar" | "inline" | "drawer";
  // For a list that holds its own copy of the chats.
  onRenamed?: (title: string) => void;
  onDeleted?: () => void;
};

// Per-conversation actions in the sidebar: rename and delete. Mirrors
// SectionRowMenu, but talks to the chat route handlers over fetch rather than
// to a server action — there are no chat entries in app/actions.ts, and the
// rest of the chat client already uses these endpoints.
export function ConversationRowMenu({
  conversation,
  variant = "sidebar",
  onRenamed,
  onDeleted,
}: ConversationRowMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ conversationId?: string }>();
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [title, setTitle] = React.useState(conversation.title);
  const [pending, setPending] = React.useState(false);

  // Keep the trigger from activating the row's link.
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  const rename = async () => {
    const next = title.trim();
    if (!next || next === conversation.title) {
      setRenameOpen(false);
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/chat/conversations/${conversation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: next }),
      });
      if (!response.ok) throw new Error("Rename failed");
      setRenameOpen(false);
      onRenamed?.(next);
      // The sidebar list is server-rendered, so re-run the layout to pick it up.
      router.refresh();
    } catch {
      toast.error("Couldn't rename this chat. Please try again.");
    } finally {
      setPending(false);
    }
  };

  const remove = async () => {
    setPending(true);
    try {
      const response = await fetch(`/api/chat/conversations/${conversation.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Delete failed");
      setDeleteOpen(false);
      onDeleted?.();
      // Leave the conversation if it is the one currently open.
      if (params?.conversationId === conversation.id) router.push(chatPathOf(pathname));
      router.refresh();
      toast.success("Chat deleted.");
    } catch {
      toast.error("Couldn't delete this chat. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${conversation.title}`}
              title="Chat actions"
              onClick={stop}
              onPointerDown={stop}
              className={
                variant === "sidebar"
                  ? "absolute top-1/2 right-1 size-6 -translate-y-1/2 text-sidebar-foreground/60 hover:text-sidebar-foreground"
                  : variant === "drawer"
                    ? // Hidden until wanted, but never from a keyboard or a touch screen.
                      "absolute top-1/2 right-1 size-6 -translate-y-1/2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
                    : "size-7 text-muted-foreground hover:text-foreground"
              }
            />
          }
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side={variant === "sidebar" ? "right" : "bottom"}
          className="w-40"
        >
          <DropdownMenuItem
            onClick={() => {
              setTitle(conversation.title);
              setRenameOpen(true);
            }}
          >
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename chat</DialogTitle>
            <DialogDescription>Give this conversation a clearer name.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <label className="text-sm font-medium" htmlFor={`rename-${conversation.id}`}>
              Title
            </label>
            <Input
              id={`rename-${conversation.id}`}
              value={title}
              maxLength={120}
              autoFocus
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void rename();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={() => void rename()} disabled={pending || !title.trim()}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete chat?</DialogTitle>
            <DialogDescription>
              “{conversation.title}” and all of its messages will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void remove()} disabled={pending}>
              {pending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

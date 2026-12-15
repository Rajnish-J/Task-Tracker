"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteCategory } from "@/app/finance-actions";
import { CategoryDialog, type CategoryDialogTarget } from "@/components/finance/settings/category-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CategoryNode } from "@/lib/finance/category-queries";
import { CATEGORY_KIND_LABELS, CATEGORY_KIND_VALUES, type CategoryKind } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

function usageLine(node: CategoryNode): string {
  const { transactions, yearMinor } = node.usage;
  if (transactions === 0) return "Not used yet";
  const count = `${transactions.toLocaleString("en-IN")} ${transactions === 1 ? "transaction" : "transactions"}`;
  return `${count} · ${formatMoney(yearMinor)} this year`;
}

// The category tree (spec 11 FT-SET-03): Expense and Income tabs, each
// category expandable to its subcategories.
export function CategoryManager({ nodes }: { nodes: CategoryNode[] }) {
  const [kind, setKind] = React.useState<CategoryKind>("expense");
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = React.useState<CategoryDialogTarget | null>(null);
  const [deleting, setDeleting] = React.useState<CategoryNode | null>(null);

  const top = nodes.filter((node) => node.kind === kind && node.parentId === null);
  const childrenOf = (id: string) => nodes.filter((node) => node.parentId === id);

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function editTarget(node: CategoryNode): CategoryDialogTarget {
    return {
      mode: "edit",
      id: node.id,
      kind: node.kind,
      name: node.name,
      icon: node.icon,
      color: node.color,
      isSub: node.parentId !== null,
    };
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={kind} onValueChange={(next) => setKind(next as CategoryKind)}>
          <TabsList>
            {CATEGORY_KIND_VALUES.map((value) => (
              <TabsTrigger key={value} value={value}>
                {CATEGORY_KIND_LABELS[value]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button type="button" size="sm" onClick={() => setDialog({ mode: "create", kind, parent: null })}>
          <Plus className="size-4" /> Add category
        </Button>
      </div>

      <Card className="bg-card/80 backdrop-blur">
        <CardContent className="divide-y p-0">
          {top.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No {CATEGORY_KIND_LABELS[kind].toLowerCase()} categories yet.
            </p>
          ) : (
            top.map((node) => {
              const children = childrenOf(node.id);
              const open = expanded.has(node.id);
              return (
                <div key={node.id}>
                  <Row
                    node={node}
                    expandable={children.length > 0}
                    open={open}
                    subCount={children.length}
                    onToggle={() => toggle(node.id)}
                    onEdit={() => setDialog(editTarget(node))}
                    onAddSub={() => setDialog({ mode: "create", kind, parent: { id: node.id, name: node.name } })}
                    onDelete={() => setDeleting(node)}
                  />
                  {open
                    ? children.map((child) => (
                        <Row
                          key={child.id}
                          node={child}
                          nested
                          onEdit={() => setDialog(editTarget(child))}
                          onDelete={() => setDeleting(child)}
                        />
                      ))
                    : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {dialog ? (
        <CategoryDialog
          key={dialog.mode === "edit" ? dialog.id : `new-${dialog.parent?.id ?? kind}`}
          target={dialog}
          onOpenChange={(open) => !open && setDialog(null)}
        />
      ) : null}
      {deleting ? (
        <DeleteCategoryDialog
          key={deleting.id}
          node={deleting}
          subCount={childrenOfCount(nodes, deleting.id)}
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

function childrenOfCount(nodes: CategoryNode[], id: string): number {
  return nodes.filter((node) => node.parentId === id).length;
}

function Row({
  node,
  nested = false,
  expandable = false,
  open = false,
  subCount = 0,
  onToggle,
  onEdit,
  onAddSub,
  onDelete,
}: {
  node: CategoryNode;
  nested?: boolean;
  expandable?: boolean;
  open?: boolean;
  subCount?: number;
  onToggle?: () => void;
  onEdit: () => void;
  onAddSub?: () => void;
  onDelete: () => void;
}) {
  return (
    <div className={cn("flex items-center gap-2 px-3 py-2.5", nested && "bg-muted/30 pl-10")}>
      {nested ? null : (
        <button
          type="button"
          onClick={onToggle}
          disabled={!expandable}
          aria-expanded={expandable ? open : undefined}
          aria-label={expandable ? `${open ? "Collapse" : "Expand"} ${node.name}` : undefined}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
        </button>
      )}
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-lg"
        style={node.color ? { backgroundColor: `${node.color}26` } : undefined}
      >
        {node.icon ?? "🏷️"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span className="truncate">{node.name}</span>
          {node.archived ? <Badge variant="secondary">Archived</Badge> : null}
          {subCount > 0 ? (
            <span className="text-xs font-normal text-muted-foreground">
              {subCount} {subCount === 1 ? "subcategory" : "subcategories"}
            </span>
          ) : null}
        </p>
        <p className="text-xs text-muted-foreground">{usageLine(node)}</p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${node.name}`}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{node.name}</DropdownMenuLabel>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            {onAddSub ? (
              <DropdownMenuItem onClick={onAddSub}>
                <Plus />
                Add subcategory
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function DeleteCategoryDialog({
  node,
  subCount,
  onOpenChange,
}: {
  node: CategoryNode;
  subCount: number;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(true);
  const [blocked, setBlocked] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function confirm() {
    startTransition(async () => {
      const result = await deleteCategory({ id: node.id });
      if (!result.ok) {
        setBlocked(result.message);
        return;
      }
      toast.success(`${node.name} deleted`);
      handleOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {node.name}?</DialogTitle>
          <DialogDescription>
            {blocked ??
              (subCount > 0
                ? `Its ${subCount} ${subCount === 1 ? "subcategory is" : "subcategories are"} deleted with it. This works only while nothing uses them.`
                : "This works only while nothing uses it.")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{blocked ? "Close" : "Cancel"}</DialogClose>
          {blocked ? null : (
            <Button type="button" variant="destructive" disabled={pending} onClick={confirm}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

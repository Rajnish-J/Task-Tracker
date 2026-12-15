"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Archive, ArchiveRestore, ChevronRight, GripVertical, MoreHorizontal, Merge, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { archiveCategory, deleteCategory, reorderCategories, unarchiveCategory } from "@/app/finance-actions";
import { CategoryDialog, type CategoryDialogTarget } from "@/components/finance/settings/category-dialog";
import { MergeCategoryDialog } from "@/components/finance/settings/merge-category-dialog";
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
  const [merging, setMerging] = React.useState<CategoryNode | null>(null);
  const router = useRouter();

  // The order shown while a drag is being saved; the server's list takes over
  // once it comes back.
  const [order, setOrder] = React.useState<Record<string, string[]>>({});
  const [seen, setSeen] = React.useState(nodes);
  if (seen !== nodes) {
    setSeen(nodes);
    setOrder({});
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // A sibling list in the saved order (`nodes` arrives sorted), or the order
  // being saved after a drag.
  const siblings = (groupKey: string, list: CategoryNode[]) => {
    const pending = order[groupKey];
    if (!pending) return list;
    const byId = new Map(list.map((node) => [node.id, node]));
    return pending.map((id) => byId.get(id)).filter((node): node is CategoryNode => node !== undefined);
  };
  const top = siblings(
    `top-${kind}`,
    nodes.filter((node) => node.kind === kind && node.parentId === null),
  );
  const childrenOf = (id: string) =>
    siblings(
      `sub-${id}`,
      nodes.filter((node) => node.parentId === id),
    );

  async function handleDragEnd(groupKey: string, list: CategoryNode[], event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = list.map((node) => node.id);
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder((current) => ({ ...current, [groupKey]: next }));
    const result = await reorderCategories({ orderedIds: next });
    if (!result.ok) {
      setOrder((current) => {
        const copy = { ...current };
        delete copy[groupKey];
        return copy;
      });
      toast.error(result.message);
      return;
    }
    router.refresh();
  }

  async function toggleArchive(node: CategoryNode) {
    const result = node.archived ? await unarchiveCategory({ id: node.id }) : await archiveCategory({ id: node.id });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(node.archived ? `${node.name} restored` : `${node.name} archived`);
    router.refresh();
  }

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

  function rowActions(node: CategoryNode, canAddSub: boolean): RowActions {
    return {
      onEdit: () => setDialog(editTarget(node)),
      onAddSub: canAddSub ? () => setDialog({ mode: "create", kind, parent: { id: node.id, name: node.name } }) : undefined,
      onMerge: () => setMerging(node),
      onArchive: () => toggleArchive(node),
      onDelete: () => setDeleting(node),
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
        <CardContent className="p-0">
          {top.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No {CATEGORY_KIND_LABELS[kind].toLowerCase()} categories yet.
            </p>
          ) : (
            <SortableGroup
              id={`finance-categories-${kind}`}
              ids={top.map((node) => node.id)}
              sensors={sensors}
              onDragEnd={(event) => handleDragEnd(`top-${kind}`, top, event)}
            >
              {top.map((node) => {
                const children = childrenOf(node.id);
                const open = expanded.has(node.id);
                return (
                  <SortableRow key={node.id} id={node.id} className="border-b last:border-b-0">
                    {(handle) => (
                      <>
                        <Row
                          node={node}
                          handle={handle}
                          expandable={children.length > 0}
                          open={open}
                          subCount={children.length}
                          onToggle={() => toggle(node.id)}
                          actions={rowActions(node, true)}
                        />
                        {open ? (
                          <SortableGroup
                            id={`finance-subcategories-${node.id}`}
                            ids={children.map((child) => child.id)}
                            sensors={sensors}
                            onDragEnd={(event) => handleDragEnd(`sub-${node.id}`, children, event)}
                          >
                            {children.map((child) => (
                              <SortableRow key={child.id} id={child.id}>
                                {(childHandle) => (
                                  <Row node={child} nested handle={childHandle} actions={rowActions(child, false)} />
                                )}
                              </SortableRow>
                            ))}
                          </SortableGroup>
                        ) : null}
                      </>
                    )}
                  </SortableRow>
                );
              })}
            </SortableGroup>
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
          onMerge={() => {
            setDeleting(null);
            setMerging(deleting);
          }}
          onArchive={() => {
            const node = deleting;
            setDeleting(null);
            void toggleArchive(node);
          }}
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
      {merging ? (
        <MergeCategoryDialog
          key={merging.id}
          from={merging}
          nodes={nodes}
          onOpenChange={(open) => !open && setMerging(null)}
        />
      ) : null}
    </div>
  );
}

function childrenOfCount(nodes: CategoryNode[], id: string): number {
  return nodes.filter((node) => node.parentId === id).length;
}

type RowActions = {
  onEdit: () => void;
  onAddSub?: () => void;
  onMerge: () => void;
  onArchive: () => void;
  onDelete: () => void;
};

type DragHandle = React.ComponentProps<"button">;

function SortableGroup({
  id,
  ids,
  sensors,
  onDragEnd,
  children,
}: {
  id: string;
  ids: string[];
  sensors: ReturnType<typeof useSensors>;
  onDragEnd: (event: DragEndEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

// A draggable row: `children` receives the props for its grip button.
function SortableRow({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: (handle: DragHandle) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : undefined,
    position: isDragging ? "relative" : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style} className={cn("bg-card", className)}>
      {children({ ...attributes, ...listeners } as DragHandle)}
    </div>
  );
}

function Row({
  node,
  handle,
  nested = false,
  expandable = false,
  open = false,
  subCount = 0,
  onToggle,
  actions,
}: {
  node: CategoryNode;
  handle: DragHandle;
  nested?: boolean;
  expandable?: boolean;
  open?: boolean;
  subCount?: number;
  onToggle?: () => void;
  actions: RowActions;
}) {
  return (
    <div className={cn("flex items-center gap-2 px-3 py-2.5", nested && "bg-muted/30 pl-8", node.archived && "opacity-60")}>
      <button
        type="button"
        aria-label={`Drag to reorder ${node.name}`}
        {...handle}
        className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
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
            <DropdownMenuItem onClick={actions.onEdit}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            {actions.onAddSub ? (
              <DropdownMenuItem onClick={actions.onAddSub}>
                <Plus />
                Add subcategory
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={actions.onMerge}>
              <Merge />
              Merge into…
            </DropdownMenuItem>
            <DropdownMenuItem onClick={actions.onArchive}>
              {node.archived ? <ArchiveRestore /> : <Archive />}
              {node.archived ? "Restore" : "Archive"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={actions.onDelete}>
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
  onMerge,
  onArchive,
  onOpenChange,
}: {
  node: CategoryNode;
  subCount: number;
  onMerge: () => void;
  onArchive: () => void;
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
          {blocked ? (
            <>
              {node.archived ? null : (
                <Button type="button" variant="secondary" onClick={onArchive}>
                  Archive instead
                </Button>
              )}
              <Button type="button" onClick={onMerge}>
                Merge into…
              </Button>
            </>
          ) : (
            <Button type="button" variant="destructive" disabled={pending} onClick={confirm}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { mergeRefusal } from "@/lib/finance/category-merge";
import type { CategoryKind } from "@/lib/finance/constants";
import { categorySchema, deleteAllDataSchema, mergeCategoriesSchema, updateCategorySchema, updateSettingsSchema } from "@/lib/finance/schemas";

import { fieldErrors } from "~/lib/ui/forms";

import type { CategoryNode } from "./types";

export type TreeNode = CategoryNode & { children: CategoryNode[] };

// Top-level categories of a kind, each with its subcategories, in the user's order (the API sorts them).
export function buildTree(nodes: readonly CategoryNode[], kind: CategoryKind): TreeNode[] {
  return nodes
    .filter((n) => n.kind === kind && n.parentId === null)
    .map((n) => ({ ...n, children: nodes.filter((c) => c.parentId === n.id) }));
}

// Where a category can be merged: the same kind, active, and allowed by the web's rules.
export function mergeTargets(nodes: readonly CategoryNode[], from: CategoryNode): CategoryNode[] {
  return nodes.filter((n) => !n.archived && mergeRefusal(from, n) === null);
}

export type CategoryForm = { name: string; icon: string };
export const categoryBody = (f: CategoryForm, kind: CategoryKind, parentId?: string | null) => ({ kind, parentId: parentId ?? "", name: f.name, icon: f.icon, color: "" });
export const validateNew = (f: CategoryForm, kind: CategoryKind, parentId?: string | null) => fieldErrors(categorySchema, categoryBody(f, kind, parentId)).errors;
export const validateEdit = (id: string, f: CategoryForm) => fieldErrors(updateCategorySchema, { id, name: f.name, icon: f.icon, color: "" }).errors;
export const validateMerge = (fromId: string, intoId: string, confirmBudgets = false) => fieldErrors(mergeCategoriesSchema, { fromId, intoId, confirmBudgets }).errors;

// The order to send after moving one id up or down among its siblings; the rest keep their places.
export function reorderIds(ids: readonly string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return [...ids];
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export const usageText = (n: CategoryNode): string => {
  const parts = [n.usage.transactions ? `${n.usage.transactions} transaction${n.usage.transactions === 1 ? "" : "s"}` : "", n.usage.budgets ? `${n.usage.budgets} budget${n.usage.budgets === 1 ? "" : "s"}` : "", n.usage.rules ? `${n.usage.rules} recurring` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Not used yet";
};

export const validateDefaultAccount = (id: string) => fieldErrors(updateSettingsSchema, { defaultAccountId: id }).errors;
export const validateDeleteAll = (text: string) => fieldErrors(deleteAllDataSchema, { confirmation: text }).errors;

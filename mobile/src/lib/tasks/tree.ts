import type { SectionNode, SectionProject, SectionsTree } from "./types";

export type TreeRow =
  | { kind: "section"; key: string; depth: number; node: SectionNode; open: boolean }
  | { kind: "project"; key: string; depth: number; project: SectionProject };

// Flattens the tree for a list; a collapsed section hides its projects and children.
export function flattenTree(data: SectionsTree, collapsed: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (node: SectionNode, depth: number) => {
    const open = !collapsed.has(node.id);
    rows.push({ kind: "section", key: `s:${node.id}`, depth, node, open });
    if (!open) return;
    for (const child of node.children) walk(child, depth + 1);
    for (const project of node.projects) rows.push({ kind: "project", key: `p:${project.id}`, depth: depth + 1, project });
  };
  for (const node of data.tree) walk(node, 0);
  for (const project of data.ungroupedProjects) rows.push({ kind: "project", key: `p:${project.id}`, depth: 0, project });
  return rows;
}

// Sections a section can move under: everything except itself and its own descendants.
export function parentOptions(data: SectionsTree, selfId?: string): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const walk = (node: SectionNode, prefix: string) => {
    if (node.id === selfId) return;
    out.push({ value: node.id, label: `${prefix}${node.name}` });
    for (const c of node.children) walk(c, `${prefix}› `);
  };
  data.tree.forEach((n) => walk(n, ""));
  return out;
}

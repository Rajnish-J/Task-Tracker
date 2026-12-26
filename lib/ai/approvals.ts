import { and, eq, gt, sql } from "drizzle-orm";

import type { ApprovalView } from "@/lib/ai/chat-types";
import { executeTool } from "@/lib/ai/tools";
import type { Executor } from "@/lib/ai/turn-store";
import { db } from "@/lib/db";
import { chatApprovals, conversations } from "@/lib/db/schema";
import { userCipher } from "@/lib/security/cipher";
import { openTaskTree } from "@/lib/security/task-tree";

// Large deletes wait for the user (CHAT-SAFE-01). The server, not the model,
// decides what waits: the request is stored, and only the user's answer runs it,
// once, within ten minutes.

const EXPIRES_MS = 10 * 60 * 1_000;

const APPROVAL = "ChatApproval";

export function needsApproval(tool: string, earlierTaskDeletes: number) {
  if (["delete_project", "delete_section", "delete_column"].includes(tool)) return true;
  return tool === "delete_task" && earlierTaskDeletes > 0;
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// The item's name and what goes with it. Null when it is not the user's, so the
// tool runs and reports that itself; nothing is deleted either way.
export async function describeDelete(uid: string, tool: string, args: Record<string, unknown>) {
  const id = (key: string) => String(args[key] ?? "");
  if (tool === "delete_section") {
    const section = await db.query.sections.findFirst({
      where: (s, { eq, and }) => and(eq(s.id, id("sectionId")), eq(s.userId, uid)),
      columns: { name: true },
      with: { projects: { columns: { id: true } } },
    });
    if (!section) return null;
    return {
      title: `Delete section “${section.name}”`,
      detail: `${count(section.projects.length, "project")} kept and ungrouped`,
    };
  }

  const project = await db.query.projects.findFirst({
    where: (p, { eq, and }) => and(eq(p.id, id("projectId")), eq(p.userId, uid)),
    columns: { name: true },
    with: {
      columns: {
        columns: { id: true, name: true },
        with: {
          tasks: {
            columns: { id: true, title: true, titleEnc: true },
            with: { storyTasks: { columns: { id: true } } },
          },
        },
      },
    },
  });
  if (!project) return null;
  const tasks = project.columns.flatMap((column) => column.tasks);

  if (tool === "delete_project") {
    return {
      title: `Delete project “${project.name}”`,
      detail: `${count(project.columns.length, "column")}, ${count(tasks.length, "task")}`,
    };
  }
  if (tool === "delete_column") {
    const column = project.columns.find((c) => c.id === id("columnId"));
    if (!column) return null;
    return {
      title: `Delete column “${column.name}” from “${project.name}”`,
      detail: `${count(column.tasks.length, "task")} moved to another column`,
    };
  }
  const task = tasks.find((t) => t.id === id("taskId"));
  if (!task) return null;
  await openTaskTree(task, { uid, teamId: null });
  return {
    title: `Delete task “${task.title}”`,
    detail: `${count(task.storyTasks.length, "checklist item")}, from “${project.name}”`,
  };
}

type Row = typeof chatApprovals.$inferSelect;

async function toView(uid: string, row: Row): Promise<ApprovalView> {
  const cipher = await userCipher(uid);
  const [title, detail = ""] = (
    cipher.openText(APPROVAL, "label", row.labelEnc, row.label) ?? "Delete"
  ).split("\n");
  const expired = row.status === "pending" && row.expiresAt.getTime() <= Date.now();
  return {
    id: row.id,
    title,
    detail,
    status: expired ? "expired" : row.status,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function createApproval(
  uid: string,
  conversationId: string,
  tool: string,
  args: unknown,
  { title, detail }: { title: string; detail: string },
) {
  const label = `${title.replace(/\n/g, " ")}\n${detail.replace(/\n/g, " ")}`;
  const [row] = await db
    .insert(chatApprovals)
    .values({
      conversationId,
      tool,
      args,
      label,
      labelEnc: (await userCipher(uid)).text(APPROVAL, "label", label),
      expiresAt: new Date(Date.now() + EXPIRES_MS),
    })
    .returning();
  return toView(uid, row);
}

export async function listApprovals(uid: string, conversationId: string, tx: Executor = db) {
  const rows = await tx
    .select()
    .from(chatApprovals)
    .where(eq(chatApprovals.conversationId, conversationId))
    .orderBy(chatApprovals.createdAt);
  return Promise.all(rows.map((row) => toView(uid, row)));
}

export const pendingApprovals = async (uid: string, conversationId: string, tx?: Executor) =>
  (await listApprovals(uid, conversationId, tx)).filter((a) => a.status === "pending");

// A new message moves the conversation on: an unanswered delete is dropped.
export async function cancelPending(conversationId: string, tx: Executor = db) {
  await tx
    .update(chatApprovals)
    .set({ status: "cancelled", decidedAt: new Date() })
    .where(and(eq(chatApprovals.conversationId, conversationId), eq(chatApprovals.status, "pending")));
}

// The approval, if the chat it belongs to is this user's.
export async function findApproval(uid: string, approvalId: string) {
  const [found] = await db
    .select({ approval: chatApprovals })
    .from(chatApprovals)
    .innerJoin(conversations, eq(conversations.id, chatApprovals.conversationId))
    .where(and(eq(chatApprovals.id, approvalId), eq(conversations.userId, uid)));
  return found?.approval;
}

export type Decision = "approve" | "cancel";

// Claims the approval and, if approved, runs exactly what was asked. Null when
// it was already answered or has expired: the claim is one conditional update,
// so two answers arriving together cannot both get through.
export async function decideApproval(uid: string, row: Row, decision: Decision) {
  const status = decision === "approve" ? "approved" : "cancelled";
  const [claimed] = await db
    .update(chatApprovals)
    .set({ status, decidedAt: new Date() })
    .where(
      and(
        eq(chatApprovals.id, row.id),
        eq(chatApprovals.status, "pending"),
        gt(chatApprovals.expiresAt, sql`now()`),
      ),
    )
    .returning();
  if (!claimed) return null;

  const view = await toView(uid, claimed);
  const what = view.title.replace(/^Delete /, "");
  if (decision === "cancel") {
    return { approval: view, text: `Cancelled. The ${what} was not deleted.`, deleted: false };
  }

  // The same ownership checks as any delete: an item that has gone, or is no
  // longer the user's, is refused here.
  const result = await executeTool(claimed.tool, claimed.args, uid);
  if (result.isError) {
    await db.update(chatApprovals).set({ status: "failed" }).where(eq(chatApprovals.id, row.id));
    return {
      approval: { ...view, status: "failed" as const },
      text: `Could not delete the ${what}: ${result.content}`,
      deleted: false,
    };
  }
  return { approval: view, text: `Deleted the ${what}.`, deleted: true };
}

const YES = /^(yes|y|yes please|yes,? delete( it| them)?|delete (it|them)|confirm|ok|okay|sure|go ahead|do it)$/;
const NO = /^(no|n|no thanks|no,? leave it|leave it|cancel|don'?t|do not|stop|keep it)$/;

// Only a plain answer counts. "Yes, and also rename it" goes to the model.
export function typedAnswer(message: string): Decision | null {
  const text = message.trim().toLowerCase().replace(/[.!\s]+$/, "");
  if (YES.test(text)) return "approve";
  return NO.test(text) ? "cancel" : null;
}

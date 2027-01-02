import { and, eq, gt, sql } from "drizzle-orm";

import type { ApprovalView } from "@/lib/ai/chat-types";
import { PAST_TENSE } from "@/lib/ai/client/messages";
import { localDate } from "@/lib/ai/context";
import { trackerOf } from "@/lib/ai/tool-catalog";
import { executeTool } from "@/lib/ai/tools";
import { FINANCE_CHANGE_TOOLS, financeChange } from "@/lib/ai/tools/finance";
import { healthChange } from "@/lib/ai/tools/health";
import { toolError, type Change, type ToolContext, type ToolResult } from "@/lib/ai/tools/shared";
import type { Executor } from "@/lib/ai/turn-store";
import { db } from "@/lib/db";
import { chatApprovals, conversations } from "@/lib/db/schema";
import { userCipher } from "@/lib/security/cipher";
import { openTaskTree } from "@/lib/security/task-tree";

// Large deletes, health deletes and every finance change wait for the user
// (CHAT-SAFE-01, CHAT-TRACK-04). The server, not the model, decides what waits:
// the request is stored, and only the user's answer runs it, once, within ten
// minutes.

const EXPIRES_MS = 10 * 60 * 1_000;

const APPROVAL = "ChatApproval";

export function needsApproval(tool: string, earlierTaskDeletes: number) {
  if (["delete_project", "delete_section", "delete_column"].includes(tool)) return true;
  return tool === "delete_task" && earlierTaskDeletes > 0;
}

// A health or finance change that waits, described for its card. Null for a tool
// that does not wait. One that could not work is an error for the model, so the
// user is never shown a card that would fail.
export async function describeChange(
  tool: string,
  args: unknown,
  context: ToolContext,
): Promise<{ about: Pick<Change, "title" | "detail"> } | { error: ToolResult } | null> {
  const prepare =
    tool === "delete_health_entry" ? healthChange : FINANCE_CHANGE_TOOLS.includes(tool) ? financeChange : null;
  if (!prepare) return null;
  try {
    return { about: await prepare(tool, args, context) };
  } catch (error) {
    return { error: toolError(tool, error) };
  }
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
  const [title, ...detail] = (
    cipher.openText(APPROVAL, "label", row.labelEnc, row.label) ?? "Delete"
  ).split("\n");
  const action = title.split(" ")[0];
  const expired = row.status === "pending" && row.expiresAt.getTime() <= Date.now();
  return {
    id: row.id,
    title,
    detail: detail.join("\n"),
    ...(action === "Delete" ? {} : { action }),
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
  timeZone: string | null = null,
  today = localDate(timeZone ?? undefined),
) {
  const label = `${title.replace(/\n/g, " ")}\n${detail}`;
  const cipher = await userCipher(uid);
  // Amounts, notes and measurements are never written as plain text here.
  const sealed = trackerOf(tool) !== "tasks";
  const [row] = await db
    .insert(chatApprovals)
    .values({
      conversationId,
      tool,
      args: sealed ? {} : args,
      argsEnc: sealed ? cipher.json(APPROVAL, "args", { args, timeZone, today }) : null,
      label: sealed ? tool : label,
      labelEnc: cipher.text(APPROVAL, "label", label),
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

// A new message moves the conversation on: an unanswered request is dropped.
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

// What the chat says once a request is answered.
function outcomeTexts(tool: string, title: string) {
  const [verb, ...rest] = title.split(" ");
  const what = rest.join(" ");
  if (trackerOf(tool) === "tasks") {
    return {
      done: `Deleted the ${what}.`,
      cancelled: `Cancelled. The ${what} was not deleted.`,
      failed: `Could not delete the ${what}`,
    };
  }
  return {
    done: `${PAST_TENSE[verb] ?? "Done:"} ${what}.`,
    cancelled: `Cancelled. Nothing was ${verb === "Delete" ? "deleted" : "changed"}.`,
    failed: `Could not ${verb.toLowerCase()} ${what}`,
  };
}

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
  const texts = outcomeTexts(claimed.tool, view.title);
  if (decision === "cancel") return { approval: view, text: texts.cancelled, changed: false };

  // The same checks as any other call, against the data as it is now: an item
  // that has gone, or is no longer the user's, is refused here.
  // `today` is the day it was asked, which is the one on the card: answering just
  // after midnight must not move it to the next day.
  const { args, timeZone, today } = (await userCipher(uid)).openJson<{
    args: unknown;
    timeZone: string | null;
    today?: string;
  }>(
    APPROVAL,
    "args",
    claimed.argsEnc,
    null,
  ) ?? { args: claimed.args, timeZone: null, today: undefined };
  const result = await executeTool(
    claimed.tool,
    args,
    uid,
    today ?? localDate(timeZone ?? undefined),
    timeZone,
  );
  if (result.isError) {
    await db.update(chatApprovals).set({ status: "failed" }).where(eq(chatApprovals.id, row.id));
    return {
      approval: { ...view, status: "failed" as const },
      text: `${texts.failed}: ${result.content}`,
      // Part of it may have worked.
      changed: Boolean(result.changed),
    };
  }
  return { approval: view, text: texts.done, changed: true };
}

const YES = /^(yes|y|yes please|yes,? delete( it| them)?|delete (it|them)|confirm|ok|okay|sure|go ahead|do it)$/;
const NO = /^(no|n|no thanks|no,? leave it|leave it|cancel|don'?t|do not|stop|keep it)$/;

// Only a plain answer counts. "Yes, and also rename it" goes to the model.
// Nor does "delete it" while something other than a delete is waiting.
export function typedAnswer(
  message: string,
  waiting: readonly Pick<ApprovalView, "action">[] = [],
): Decision | null {
  const text = message.trim().toLowerCase().replace(/[.!\s]+$/, "");
  if (text.includes("delete") && waiting.some((approval) => approval.action)) return null;
  if (YES.test(text)) return "approve";
  return NO.test(text) ? "cancel" : null;
}

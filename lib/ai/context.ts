import type { ModelMessage } from "ai";
import { asc } from "drizzle-orm";

import { db, type UserTx } from "@/lib/db";

// The snapshot is paid for on every message, so a large workspace is cut off
// and the model is told to look the rest up.
export const SNAPSHOT_SECTIONS = 30;
export const SNAPSHOT_PROJECTS = 25;

// "YYYY-MM-DD" where the user is.
export function localDate(timeZone?: string, now = new Date()) {
  return todayLine(timeZone, now).match(/\d{4}-\d{2}-\d{2}/)![0];
}

// The zone if it is one, so that nothing later fails on a made-up name.
export function knownTimeZone(timeZone?: string): string | null {
  if (!timeZone) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return timeZone;
  } catch {
    return null;
  }
}

// Today where the user is, not where the server is. An unknown or missing zone
// falls back to UTC.
export function todayLine(timeZone?: string, now = new Date()) {
  const format = (zone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "long",
    }).formatToParts(now);
  let zone = timeZone || "UTC";
  let parts;
  try {
    parts = format(zone);
  } catch {
    zone = "UTC";
    parts = format(zone);
  }
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return `Today is ${part("weekday")} ${part("year")}-${part("month")}-${part("day")} (time zone ${zone}).`;
}

// What changes from one message to the next. It travels with the newest message,
// not in the instructions, so the start of the prompt stays the same.
export function contextBlock(
  snapshot: string,
  // cards: this client draws the tasks find_tasks returns. Older apps do not.
  // transactions: it draws those find_transactions returns as well.
  // note: anything else to say about this message.
  {
    timeZone,
    cards,
    transactions,
    note,
    now,
  }: { timeZone?: string; cards?: boolean; transactions?: boolean; note?: string; now?: Date } = {},
) {
  const parts = [todayLine(timeZone, now), snapshot];
  if (cards) {
    parts.push(
      "The user sees the tasks find_tasks returns as cards with links. Do not list them again: say in a sentence how many there are and what stands out.",
    );
  }
  if (transactions) {
    parts.push("The same goes for the transactions find_transactions returns.");
  }
  if (note) parts.push(note);
  return `<context>\n${parts.join("\n\n")}\n</context>`;
}

// Puts the block in front of the newest user message, for this request only.
export function withContext(messages: ModelMessage[], block: string): ModelMessage[] {
  const at = messages.findLastIndex((message) => message.role === "user");
  if (at === -1) return messages;
  const { content } = messages[at];
  const rest = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;
  return messages.with(at, {
    role: "user",
    content: [{ type: "text", text: block }, ...rest],
  } as ModelMessage);
}

// Compact snapshot of the user's workspace injected as the volatile second
// system block, so the model can resolve names → ids without a tool round-trip
// for common requests. Queries db directly with the given uid — never call the
// lib/data.ts readers here (they resolve the session and redirect() on miss,
// which is unsupported inside a route handler).
export async function buildWorkspaceContext(
  uid: string,
  tx: typeof db | UserTx = db,
): Promise<string> {
  // One after the other: a transaction has one connection.
  const sectionRows = await tx.query.sections.findMany({
      where: (sections, { eq }) => eq(sections.userId, uid),
      orderBy: (sections) => [asc(sections.position), asc(sections.name)],
      columns: { id: true, name: true, parentId: true },
  });
  const projectRows = await tx.query.projects.findMany({
      where: (projects, { eq }) => eq(projects.userId, uid),
      orderBy: (projects) => [asc(projects.position), asc(projects.name)],
      columns: { id: true, name: true, sectionId: true },
      with: {
        columns: {
          orderBy: (columns) => [asc(columns.position)],
          columns: { id: true, name: true, position: true },
        },
      },
  });

  const sectionNameById = new Map(sectionRows.map((s) => [s.id, s.name]));

  const lines: string[] = [
    "WORKSPACE SNAPSHOT (ids are canonical — always use ids, never names, in tool calls)",
  ];

  lines.push("Sections:");
  if (sectionRows.length === 0) {
    lines.push("- (none)");
  }
  for (const section of sectionRows.slice(0, SNAPSHOT_SECTIONS)) {
    const parent = section.parentId
      ? sectionNameById.get(section.parentId) ?? section.parentId
      : "none";
    lines.push(`- ${section.id} "${section.name}" (parent: ${parent})`);
  }

  if (sectionRows.length > SNAPSHOT_SECTIONS) {
    lines.push(`- ${sectionRows.length - SNAPSHOT_SECTIONS} more, not shown: call list_workspace`);
  }

  lines.push("Projects (boards):");
  if (projectRows.length === 0) {
    lines.push("- (none)");
  }
  for (const project of projectRows.slice(0, SNAPSHOT_PROJECTS)) {
    const sectionName = project.sectionId
      ? sectionNameById.get(project.sectionId) ?? project.sectionId
      : "none";
    lines.push(`- ${project.id} "${project.name}" (section: ${sectionName})`);
    const cols = project.columns
      .map((column) => `${column.id} "${column.name}" (${column.position})`)
      .join(", ");
    lines.push(`  columns: ${cols || "(none)"}`);
  }

  if (projectRows.length > SNAPSHOT_PROJECTS) {
    lines.push(`- ${projectRows.length - SNAPSHOT_PROJECTS} more, not shown: call list_workspace`);
  }

  return lines.join("\n");
}

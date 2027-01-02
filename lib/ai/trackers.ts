import type { ModelMessage } from "ai";

import { buildWorkspaceContext } from "@/lib/ai/context";
import {
  OPEN_TRACKER,
  resolveEnabledTools,
  TRACKER_LABELS,
  TRACKER_TOOL_NAMES,
  TRACKERS,
  trackerOf,
  type Tracker,
} from "@/lib/ai/tool-catalog";
import { financeSnapshot } from "@/lib/ai/tools/finance";
import { healthSnapshot } from "@/lib/ai/tools/health";
import { ok, type ToolResult } from "@/lib/ai/tools/shared";

// Which trackers a reply works in, and what the model is told about each
// (CHAT-TRACK-01).

// Those this chat has already worked in, from the actions in its history.
export function usedTrackers(history: readonly ModelMessage[]): Set<Tracker> {
  const used = new Set<Tracker>();
  for (const { role, content } of history) {
    if (role !== "assistant" || typeof content === "string") continue;
    for (const part of content) {
      if (part.type !== "tool-call") continue;
      const opened = (part.input as { tracker?: unknown } | null)?.tracker;
      const tracker =
        part.toolName === OPEN_TRACKER
          ? TRACKERS.find((name) => name === opened)
          : trackerOf(part.toolName);
      if (tracker) used.add(tracker);
    }
  }
  return used;
}

// The trackers ready from the first step: the one on screen and those the chat
// already uses. Health and finance only if allowed and not switched off.
export function openAtStart({
  allowed,
  page = "tasks",
  history,
  enabledTools,
}: {
  allowed: readonly Tracker[];
  page?: Tracker;
  history: readonly ModelMessage[];
  enabledTools?: readonly string[];
}): Tracker[] {
  const on = enabledTools && new Set(resolveEnabledTools(enabledTools));
  const usable = allowed.filter(
    (tracker) =>
      tracker === "tasks" || !on || TRACKER_TOOL_NAMES[tracker].some((name) => on.has(name)),
  );
  const wanted = usedTrackers(history).add(usable.includes(page) ? page : "tasks");
  return usable.filter((tracker) => wanted.has(tracker));
}

export function trackerSnapshot(uid: string, tracker: Tracker): Promise<string> {
  if (tracker === "health") return healthSnapshot(uid);
  return tracker === "finance" ? financeSnapshot(uid) : buildWorkspaceContext(uid);
}

// The answer to open_tracker. Without the user's permission nothing is read,
// and the chat shows them the notice instead (see `notAllowed` in
// lib/ai/client/messages.ts).
export async function describeTracker(
  uid: string,
  tracker: Tracker,
  allowed: readonly Tracker[],
): Promise<ToolResult> {
  if (!allowed.includes(tracker)) {
    return ok({
      notAllowed: tracker,
      message: `The user has not allowed the assistant to read their ${TRACKER_LABELS[tracker]} data. They are being shown a notice where they can. Do not call this again.`,
    });
  }
  return { content: await trackerSnapshot(uid, tracker) };
}

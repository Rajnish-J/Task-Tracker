"use server";

import { headers } from "next/headers";

import type { SessionInfo } from "@/lib/api/contracts/sessions";
import { getCurrentUserId } from "@/lib/auth-session";
import { MutationError } from "@/lib/db/mutations";
import { listSessionsCore, revokeOtherSessionsCore, revokeSessionCore } from "@/lib/sessions/core";

export type SessionActionResult<T = object> = ({ ok: true } & T) | { ok: false; message: string };

function failure(error: unknown): { ok: false; message: string } {
  if (error instanceof MutationError) return { ok: false, message: error.message };
  console.error("[sessions] action failed", error instanceof Error ? error.message : "unknown");
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function listSessionsAction(): Promise<SessionActionResult<{ sessions: SessionInfo[] }>> {
  await getCurrentUserId();
  try {
    return { ok: true, sessions: await listSessionsCore(await headers()) };
  } catch (error) {
    return failure(error);
  }
}

export async function revokeSessionAction(id: string): Promise<SessionActionResult> {
  await getCurrentUserId();
  try {
    await revokeSessionCore(await headers(), id);
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function revokeOtherSessionsAction(): Promise<SessionActionResult<{ revoked: number }>> {
  await getCurrentUserId();
  try {
    return { ok: true, revoked: await revokeOtherSessionsCore(await headers()) };
  } catch (error) {
    return failure(error);
  }
}

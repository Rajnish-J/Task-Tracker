"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import {
  toFinanceActionFailure,
  unknownFinanceFailure,
  type FinanceActionFailure,
  type FinanceActionResult,
  type FinanceFieldErrors,
} from "@/lib/finance/errors";
import {
  postOccurrenceCore,
  previewReconcileCore,
  reconcileAccountCore,
  skipOccurrenceCore,
  type PostOccurrenceResult,
  type ReconcilePreview,
  type ReconcileResult,
} from "@/lib/finance/mutations";
import {
  occurrenceSchema,
  postOccurrenceSchema,
  reconcilePreviewSchema,
  reconcileSchema,
  toFinanceFieldErrors,
} from "@/lib/finance/schemas";
import { getFinanceUserId } from "@/lib/finance/session";
import { getHealthToday } from "@/lib/health/today";

// Server actions for the finance module. Thin wrappers over
// lib/finance/mutations.ts: parse with the shared Zod schemas, take the user
// from the session (never from the input), run the core, revalidate every
// finance page. A FinanceValidationError becomes { ok: false, … } with our
// own message; anything else is logged and returned as code "unknown".

function invalid(fieldErrors: FinanceFieldErrors, message = "Check the highlighted fields."): FinanceActionFailure {
  return { ok: false, code: "invalid", fieldErrors, message };
}

function fromMutationError(error: unknown): FinanceActionFailure {
  unstable_rethrow(error);
  const failure = toFinanceActionFailure(error);
  if (failure) return failure;
  console.error("[finance] server action failed", error);
  return unknownFinanceFailure();
}

function revalidateFinance() {
  revalidatePath("/finance", "layout");
}

// ---------------------------------------------------------------------------
// Reconcile (spec 3 FT-LEDGER-04)
// ---------------------------------------------------------------------------

export async function previewReconcile(input: {
  accountId: string;
  onDate: string;
}): Promise<FinanceActionResult<ReconcilePreview>> {
  const userId = await getFinanceUserId();
  const today = await getHealthToday();
  const parsed = reconcilePreviewSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    return { ok: true, data: await previewReconcileCore(userId, parsed.data) };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function reconcileAccount(input: {
  accountId: string;
  onDate: string;
  actualBalanceMinor: number;
  note?: string;
}): Promise<FinanceActionResult<ReconcileResult>> {
  const userId = await getFinanceUserId();
  const today = await getHealthToday();
  const parsed = reconcileSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await reconcileAccountCore(userId, parsed.data, today);
    if (result.transactionId) revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Recurring due items (spec 9 FT-RECUR-02), posted from the Overview
// ---------------------------------------------------------------------------

export async function postOccurrence(input: {
  ruleId: string;
  month: string;
  amountMinor?: number;
}): Promise<FinanceActionResult<PostOccurrenceResult>> {
  const userId = await getFinanceUserId();
  const today = await getHealthToday();
  const parsed = postOccurrenceSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await postOccurrenceCore(userId, parsed.data, today);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function skipOccurrence(input: { ruleId: string; month: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const today = await getHealthToday();
  const parsed = occurrenceSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await skipOccurrenceCore(userId, parsed.data, today);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

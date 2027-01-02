import type { JSONSchema7 } from "@ai-sdk/provider";
import { z } from "zod";

import { FinanceValidationError, mapDatabaseError, postgresErrorCode } from "@/lib/finance/errors";
import { HealthValidationError } from "@/lib/health/errors";

// What the assistant's tool files share: how a tool is described to the model,
// and how its outcome is reported.

// Plain JSON Schema tool definitions. lib/ai/tool-set.ts adapts these into the
// AI SDK ToolSet. Every character here is sent with every message, so they are
// kept short (a test holds each tracker to a limit).
export type ChatToolDef = {
  name: string;
  description: string;
  input_schema: JSONSchema7;
};

export const tool = (
  name: string,
  description: string,
  properties: Record<string, JSONSchema7> = {},
  required: string[] = [],
): ChatToolDef => ({
  name,
  description,
  input_schema: {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  },
});

export const str = { type: "string" as const };
export const num = { type: "number" as const };
export const bool = { type: "boolean" as const };
export const text = (description: string) => ({ type: "string" as const, description });
export const date = text("YYYY-MM-DD");
export const oneOf = (values: readonly string[]) => ({ type: "string" as const, enum: [...values] });

// Removing a value is its own, named request. Models send null for fields they
// are not changing, so null must never erase anything.
export const clearList = (fields: string[]) => ({
  type: "array" as const,
  items: { type: "string" as const, enum: fields },
  description: "Only fields the user asked to remove",
});

// changed: an error that came after part of the work was done.
export type ToolResult = { content: string; isError?: boolean; changed?: boolean };

export const ok = (payload: unknown): ToolResult => ({ content: JSON.stringify(payload) });
export const fail = (message: string): ToolResult => ({ content: message, isError: true });

// Who is asking, and when and where it is for them.
export type ToolContext = { uid: string; today: string; timeZone: string | null };

// A change that is described to the user before it runs (CHAT-TRACK-04). Making
// one checks the input, so what the card shows is what `run` will do.
export type Change = {
  // Starts with the verb on the button: "Add", "Update", "Delete".
  title: string;
  // One line for each thing that changes.
  detail: string;
  run: () => Promise<ToolResult>;
};

export type Input = Record<string, unknown>;

// Models send null or "" for a field they have nothing to say about. Neither
// means "remove": that is what `clear` is for.
export function given(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(given);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== null && entry !== undefined && entry !== "")
      .map(([key, entry]) => [key, given(entry)]),
  );
}

// What an edit keeps for each field: nothing if it is listed in `clear`, else
// the new value, else what is stored.
export function keeper(input: Input) {
  const cleared = new Set(z.array(z.string()).optional().parse(input.clear) ?? []);
  return <T>(field: string, current: T): unknown =>
    cleared.has(field) ? undefined : (input[field] ?? current ?? undefined);
}

// A message the model can act on. The details of an unexpected error are not
// logged: a database error can quote the amounts and notes it was given.
export function toolError(name: string, error: unknown): ToolResult {
  if (error instanceof z.ZodError) {
    const [issue] = error.issues;
    const field = issue?.path.join(".");
    return fail(field ? `${field}: ${issue.message}` : (issue?.message ?? "That input isn't valid."));
  }
  if (error instanceof HealthValidationError || error instanceof FinanceValidationError) {
    return fail(error.message);
  }
  const known = mapDatabaseError(error);
  if (known) return fail(known.message);
  const code = postgresErrorCode(error) ?? (error instanceof Error ? error.name : "unknown");
  console.error(`Chat tool ${name} failed (${code})`);
  return fail("Something went wrong on the server. Nothing more is known; do not retry more than once.");
}

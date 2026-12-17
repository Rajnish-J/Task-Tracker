import { NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";
import { userCipher } from "@/lib/security/cipher";
import { CONVERSATION, MESSAGE } from "@/lib/security/task-tree";
import { APICallError, LoadAPIKeyError } from "@ai-sdk/provider";
import {
  RetryError,
  smoothStream,
  stepCountIs,
  streamText,
  type ModelMessage,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getChatModel, isChatConfigured, resolveModelId } from "@/lib/ai/client";
import { buildWorkspaceContext } from "@/lib/ai/context";
import {
  hasText,
  hasToolCall,
  messageText,
  normalizeStoredMessages,
} from "@/lib/ai/history";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { deriveConversationTitle } from "@/lib/ai/title";
import { ALL_TOOL_NAMES, clipArgs } from "@/lib/ai/tool-catalog";
import { selectTools } from "@/lib/ai/tool-select";
import { createToolRuntime } from "@/lib/ai/tool-set";
import { db } from "@/lib/db";
import { chatMessages, conversations } from "@/lib/db/schema";

// Node runtime is required: the Neon driver needs ws for transactions, and the
// agentic loop can stream for a while.
export const runtime = "nodejs";
export const maxDuration = 120;

// Room for a pasted block of notes (a spec, a list of tickets) rather than a
// single typed sentence — the model has a 131K context window.
const MAX_MESSAGE_CHARS = 20_000;

const bodySchema = z.object({
  conversationId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  enabledTools: z.array(z.string()).optional(),
  autoSelect: z.boolean().optional().default(false),
  // Validated by catalog lookup in resolveModelId rather than z.enum: a stale
  // tab sending a retired id should fall back to the default, not 400.
  model: z.string().max(64).optional(),
});

// The model sees up to MAX_TOOL_RESULT_CHARS (6k) of a tool result; the browser
// gets less. A 16-step turn would otherwise push ~96KB of SSE for text that is
// collapsed by default and rarely opened.
const MAX_TOOL_RESULT_UI_CHARS = 2_000;

// Hard caps keeping cost and latency bounded. One paste-to-story turn costs
// about three steps: read the board, create the task, bulk-create its items.
const MAX_STEPS = 16;

// Groq returns a whole reply in ~160ms, which reads as the answer appearing all
// at once rather than streaming. smoothStream paces it to a readable speed.
const STREAM_WORD_DELAY_MS = 15;

// smoothStream paces reasoning-delta as well as text-delta, and this model emits
// roughly five times more reasoning than answer (~313 words vs ~60 on a typical
// turn). Left in, that would spend seconds pacing text nobody ever sees, so the
// reasoning parts are dropped before the pacer runs. They are already discarded
// downstream (lib/ai/history.ts) — nothing else depends on them.
const dropReasoning = () =>
  new TransformStream<TextStreamPart<ToolSet>, TextStreamPart<ToolSet>>({
    transform(part, controller) {
      if (
        part.type === "reasoning-start" ||
        part.type === "reasoning-delta" ||
        part.type === "reasoning-end"
      ) {
        return;
      }
      controller.enqueue(part);
    },
  });
const HISTORY_ROWS = 24;

async function nextIdx(conversationId: string) {
  const [last] = await db
    .select({ idx: chatMessages.idx })
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.idx))
    .limit(1);
  return (last?.idx ?? -1) + 1;
}

// Messages are stored encrypted beside the plaintext columns (AND-SEC-06),
// under the signed-in user's key.
async function persistRow(
  uid: string,
  conversationId: string,
  role: string,
  content: unknown,
  text: string | null,
) {
  const cipher = await userCipher(uid);
  await db.insert(chatMessages).values({
    conversationId,
    idx: await nextIdx(conversationId),
    role,
    content,
    contentEnc: cipher.json(MESSAGE, "content", content),
    text,
    textEnc: cipher.text(MESSAGE, "text", text),
  });
}

// Load replayable history: last N rows, head-trimmed so the sequence starts at
// a user text message (a history starting with an orphaned tool result is
// rejected), and tail-trimmed so it never ends with an assistant tool call
// missing its result (possible if a previous stream aborted mid-loop).
async function loadHistory(uid: string, conversationId: string): Promise<ModelMessage[]> {
  const stored = await db
    .select({ role: chatMessages.role, content: chatMessages.content, contentEnc: chatMessages.contentEnc })
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.idx))
    .limit(HISTORY_ROWS);
  const cipher = await userCipher(uid);
  const rows = stored.map((row) => ({
    role: row.role,
    content: cipher.openJson(MESSAGE, "content", row.contentEnc, row.content) ?? row.content,
  }));
  rows.reverse();

  const messages = normalizeStoredMessages(rows);

  let start = 0;
  for (; start < messages.length; start += 1) {
    const message = messages[start];
    if (message.role === "user" && hasText(message)) break;
  }
  let trimmed = messages.slice(start);

  const last = trimmed[trimmed.length - 1];
  if (last?.role === "assistant" && hasToolCall(last)) {
    trimmed = trimmed.slice(0, -1);
  }

  return trimmed;
}

// Tool timings exist only in memory, so a replayed conversation would lose them.
// Stamped onto each stored tool-result block as _durationMs — a UI-only field
// that lib/ai/history.ts strips when it rebuilds messages for the provider.
function stampDurations(content: unknown, runtime: ReturnType<typeof createToolRuntime>) {
  if (!Array.isArray(content)) return content;
  return content.map((part) => {
    if (part?.type !== "tool-result") return part;
    const record = runtime.calls.get(part.toolCallId);
    return record ? { ...part, _durationMs: record.durationMs } : part;
  });
}

function sse(controller: ReadableStreamDefaultController, event: string, data: unknown) {
  controller.enqueue(
    new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
  );
}

// Turns a provider failure into something a user can act on. Retryable errors
// arrive wrapped in a RetryError once the SDK gives up, so the underlying
// APICallError has to be unwrapped or every rate limit reads as "went wrong".
function describeStreamError(error: unknown): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error;

  if (LoadAPIKeyError.isInstance(cause)) {
    return "The Groq API key is missing or invalid — check GROQ_API_KEY.";
  }
  if (APICallError.isInstance(cause)) {
    if (cause.statusCode === 401 || cause.statusCode === 403) {
      return "The Groq API key was rejected — check GROQ_API_KEY.";
    }
    if (cause.statusCode === 429) {
      // Groq meters tokens per minute, and a tool-heavy turn resends the whole
      // history on every step, so this is the limit users actually hit.
      return "Groq rate-limited this request (tokens per minute). Wait a few seconds and try again, or start a new chat so less history is resent.";
    }
    return `The AI service returned an error (${cause.statusCode ?? "unknown"}).`;
  }
  return "Something went wrong while generating a reply.";
}

export async function POST(req: Request) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const uid = session.user.id;

  if (!isChatConfigured()) {
    return NextResponse.json(
      { error: "Chat is not configured. Set GROQ_API_KEY in the environment." },
      { status: 503 },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (error) {
    // Length is the failure users actually hit, so name it instead of
    // collapsing every parse problem into one opaque message.
    const tooLong =
      error instanceof z.ZodError &&
      error.issues.some((issue) => issue.code === "too_big" && issue.path[0] === "message");
    return NextResponse.json(
      {
        error: tooLong
          ? `That message is too long — trim it to ${MAX_MESSAGE_CHARS.toLocaleString()} characters, or split it across two messages.`
          : "Invalid request body",
      },
      { status: 400 },
    );
  }

  // Load or create the conversation, ownership-checked.
  let conversationId = body.conversationId;
  if (conversationId) {
    const owned = await db.query.conversations.findFirst({
      where: and(eq(conversations.id, conversationId), eq(conversations.userId, uid)),
      columns: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
  } else {
    const [created] = await db
      .insert(conversations)
      .values({
        title: deriveConversationTitle(body.message),
        titleEnc: (await userCipher(uid)).text(CONVERSATION, "title", deriveConversationTitle(body.message)),
        userId: uid,
      })
      .returning({ id: conversations.id });
    conversationId = created.id;
  }

  await persistRow(
    uid,
    conversationId,
    "user",
    [{ type: "text", text: body.message }],
    body.message,
  );
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));

  const [history, snapshot] = await Promise.all([
    loadHistory(uid, conversationId),
    buildWorkspaceContext(uid),
  ]);

  // Auto-select only ever narrows what the user left enabled in the Tools
  // dialog; an empty enabledTools means "no filter", matching createToolRuntime.
  const pool = body.enabledTools?.length ? body.enabledTools : ALL_TOOL_NAMES;
  const selection = body.autoSelect ? selectTools(body.message, pool) : null;
  const toolRuntime = createToolRuntime(uid, selection?.names ?? body.enabledTools);
  const system = buildSystemPrompt(snapshot);
  const modelId = resolveModelId(body.model);
  const model = getChatModel(body.model);

  const convId = conversationId;
  const stream = new ReadableStream({
    async start(controller) {
      try {
        sse(controller, "meta", { conversationId: convId, model: modelId });
        if (selection) {
          sse(controller, "selection", {
            selected: selection.selected,
            total: selection.total,
            reason: selection.reason,
          });
        }

        const result = streamText({
          model,
          system,
          messages: history,
          tools: toolRuntime.tools,
          // Zero temperature is load-bearing, not cosmetic: at the default the
          // model rewrites pasted titles (it turned "Checkout revamp" into
          // "Checkout revivamp"). Verbatim fidelity is the point of this flow.
          temperature: 0,
          maxOutputTokens: 8192,
          stopWhen: stepCountIs(MAX_STEPS),
          // Order matters: reasoning is filtered out before the pacer sees it.
          // Tool-call and tool-result parts pass through smoothStream untouched,
          // so tool execution is never delayed.
          experimental_transform: [
            dropReasoning,
            smoothStream({ delayInMs: STREAM_WORD_DELAY_MS, chunking: "word" }),
          ],
          abortSignal: req.signal,
        });

        for await (const part of result.fullStream) {
          switch (part.type) {
            case "text-delta":
              sse(controller, "text", { delta: part.text });
              break;
            case "tool-call": {
              // Labels and the rendered signature are derived client-side from
              // the (already client-safe) tool catalog, so they are not resent
              // on every call.
              const { args, truncated } = clipArgs(part.input);
              sse(controller, "tool", {
                state: "start",
                id: part.toolCallId,
                name: part.toolName,
                args,
                argsTruncated: truncated,
              });
              break;
            }
            case "tool-result":
            case "tool-error": {
              const record = toolRuntime.calls.get(part.toolCallId);
              // tool-error also fires for NoSuchToolError / InvalidToolInputError,
              // where execute never ran and there is no record to read.
              const raw =
                record?.result ?? (part.type === "tool-error" ? String(part.error) : "");
              const result = raw.slice(0, MAX_TOOL_RESULT_UI_CHARS);
              sse(controller, "tool", {
                state: "end",
                id: part.toolCallId,
                name: part.toolName,
                ok: part.type === "tool-result" && !toolRuntime.failed.has(part.toolCallId),
                durationMs: record?.durationMs ?? null,
                result,
                resultTruncated: result.length < raw.length || Boolean(record?.resultTruncated),
              });
              break;
            }
            case "error":
              throw part.error;
            default:
              break;
          }
        }

        // Persist every step, not just the last one: result.response carries
        // only the final step, which would drop the assistant tool-call and
        // tool-result messages and leave replayed conversations without their
        // activity chips (and without the context to continue the thread).
        const steps = await result.steps;
        for (const step of steps) {
          for (const message of step.response.messages) {
            await persistRow(
              uid,
              convId,
              message.role,
              stampDurations(message.content, toolRuntime),
              messageText(message) || null,
            );
          }
        }

        if (steps.length >= MAX_STEPS) {
          sse(controller, "error", {
            message: "I hit my action limit for one message — please continue in a new message.",
          });
        }

        sse(controller, "done", { mutated: toolRuntime.didMutate() });
      } catch (error) {
        console.error("Chat stream failed:", error);
        const message = describeStreamError(error);
        try {
          sse(controller, "error", { message });
          sse(controller, "done", { mutated: toolRuntime.didMutate() });
        } catch {
          // Controller already closed (client disconnected) — nothing to send.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

import { after, NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";
import { userCipher } from "@/lib/security/cipher";
import { CONVERSATION, MESSAGE } from "@/lib/security/task-tree";
import {
  smoothStream,
  stepCountIs,
  streamText,
  type ModelMessage,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { addTokens, countReply, dailyLimit, runningLow, usedUpMessage } from "@/lib/ai/allowance";
import {
  cancelPending,
  createApproval,
  decideApproval,
  describeChange,
  describeDelete,
  findApproval,
  needsApproval,
  pendingApprovals,
  typedAnswer,
  type Decision,
} from "@/lib/ai/approvals";
import type { ApprovalView } from "@/lib/ai/chat-types";
import {
  backupFor,
  chatProviderOptions,
  getChatModel,
  isChatConfigured,
  providerForModel,
  resolveModelId,
} from "@/lib/ai/client";
import {
  buildWorkspaceContext,
  contextBlock,
  knownTimeZone,
  localDate,
  withContext,
} from "@/lib/ai/context";
import {
  dropUnanswered,
  hasText,
  hasToolCall,
  normalizeStoredMessages,
  noteUnfinished,
} from "@/lib/ai/history";
import { MAX_MESSAGE_CHARS, resultLimit } from "@/lib/ai/limits";
import { CHAT_PROVIDERS } from "@/lib/ai/model-catalog";
import { finishedBefore, repeatGuard, retryNote } from "@/lib/ai/done-actions";
import { doneSummary } from "@/lib/ai/done-summary";
import { resilientModel } from "@/lib/ai/resilient-model";
import { createReplyTiming, type ReplyTiming } from "@/lib/ai/reply-timing";
import { errorMessage, streamErrorCode } from "@/lib/ai/stream-error";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { watchStop } from "@/lib/ai/stop-watch";
import { deriveConversationTitle } from "@/lib/ai/title";
import { clipArgs, TRACKERS, type Tracker } from "@/lib/ai/tool-catalog";
import { createToolRuntime, type Gate } from "@/lib/ai/tool-set";
import { describeTracker, openAtStart, trackerSnapshot } from "@/lib/ai/trackers";
import { createTurnRecorder } from "@/lib/ai/turn-recorder";
import {
  expireStaleTurns,
  findTurn,
  finishTurn,
  isStopRequested,
  releaseStoppedTurn,
  requestStop,
  saveMessage,
  saveMessages,
  startTurn,
  type TurnEnd,
} from "@/lib/ai/turn-store";
import { db, type UserTx } from "@/lib/db";
import { chatMessages, chatTurns, conversations } from "@/lib/db/schema";
import { countTrips } from "@/lib/db/trips";
import { getPreferencesForUser } from "@/lib/preferences-data";

// Node runtime is required: the Neon driver needs ws for transactions, and the
// agentic loop can stream for a while.
export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({
  conversationId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  enabledTools: z.array(z.string()).optional(),
  // Validated by catalog lookup in resolveModelId rather than z.enum: a stale
  // tab sending a retired id should fall back to the default, not 400.
  model: z.string().max(64).optional(),
  // Made by the client, so that sending the same request again runs nothing.
  // Installed apps send none.
  turnId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  // Sent by clients that can show a Delete button. Others are asked in words.
  approvals: z.boolean().optional(),
  // Asks again for a message whose reply was cut short.
  retry: z.boolean().optional(),
  // The client's time zone, so "today" is the user's today.
  timeZone: z.string().max(64).optional(),
  // Sent by clients that can show the notice and the cards of the health and
  // finance trackers (CHAT-TRACK-01). Without it there are only tasks.
  trackers: z.boolean().optional(),
  // The tracker on screen, whose tools are ready first.
  page: z.enum(TRACKERS).optional().catch(undefined),
});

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

// Load replayable history: last N rows, head-trimmed so the sequence starts at
// a user text message (a history starting with an orphaned tool result is
// rejected), and tail-trimmed so it never ends with an assistant tool call
// missing its result (possible if a previous stream aborted mid-loop).
async function loadHistory(
  tx: UserTx,
  cipher: Awaited<ReturnType<typeof userCipher>>,
  conversationId: string,
): Promise<ModelMessage[]> {
  const stored = await tx
    .select({
      role: chatMessages.role,
      content: chatMessages.content,
      contentEnc: chatMessages.contentEnc,
      turnId: chatMessages.turnId,
      status: chatTurns.status,
    })
    .from(chatMessages)
    .leftJoin(chatTurns, eq(chatTurns.id, chatMessages.turnId))
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.idx))
    .limit(HISTORY_ROWS);
  const rows = stored.map((row) => ({
    role: row.role,
    turnId: row.turnId,
    content: cipher.openJson(MESSAGE, "content", row.contentEnc, row.content) ?? row.content,
  }));
  rows.reverse();

  const unfinished = new Map(
    stored.flatMap(({ turnId, status }) =>
      turnId && (status === "stopped" || status === "failed") ? [[turnId, status] as const] : [],
    ),
  );
  const messages = normalizeStoredMessages(noteUnfinished(rows, unfinished));

  let start = 0;
  for (; start < messages.length; start += 1) {
    const message = messages[start];
    if (message.role === "user" && hasText(message)) break;
  }
  let trimmed = dropUnanswered(messages.slice(start));

  const last = trimmed[trimmed.length - 1];
  if (last?.role === "assistant" && hasToolCall(last)) {
    trimmed = trimmed.slice(0, -1);
  }

  return trimmed;
}

// What earlier attempts at this message had already changed. Further back than
// the history above, since one reply can take many rows.
const RETRY_ROWS = 120;

async function loadFinished(
  tx: UserTx,
  cipher: Awaited<ReturnType<typeof userCipher>>,
  conversationId: string,
  message: string,
) {
  const rows = await tx
    .select({
      role: chatMessages.role,
      content: chatMessages.content,
      contentEnc: chatMessages.contentEnc,
      text: chatMessages.text,
      textEnc: chatMessages.textEnc,
      status: chatTurns.status,
      errorCode: chatTurns.errorCode,
    })
    .from(chatMessages)
    .leftJoin(chatTurns, eq(chatTurns.id, chatMessages.turnId))
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.idx))
    .limit(RETRY_ROWS);
  return finishedBefore(
    rows.map((row) => ({
      role: row.role,
      content: cipher.openJson(MESSAGE, "content", row.contentEnc, row.content) ?? row.content,
      text: cipher.openText(MESSAGE, "text", row.textEnc, row.text),
      cutShort: row.status === "stopped" || row.status === "failed" || Boolean(row.errorCode),
    })),
    message,
  );
}

// A client that left reads nothing more; the reply carries on without it.
function sse(controller: ReadableStreamDefaultController, event: string, data: unknown) {
  try {
    controller.enqueue(
      new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
    );
  } catch {
    // The stream is closed.
  }
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

// The answer to a repeated request: the turn that already exists. Nothing runs;
// the client reads the outcome from the saved chat.
function existingTurn(turn: NonNullable<Awaited<ReturnType<typeof findTurn>>>) {
  const stream = new ReadableStream({
    start(controller) {
      sse(controller, "meta", {
        conversationId: turn.conversationId,
        turnId: turn.id,
        model: turn.model,
      });
      sse(controller, "done", {
        mutated: false,
        saved: turn.status === "done",
        duplicate: true,
        status: turn.status,
      });
      controller.close();
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

function refuse(conflict: "used" | "busy") {
  return NextResponse.json(
    {
      error:
        conflict === "busy"
          ? "A reply is still being written in this chat. Wait for it to finish, or stop it."
          : "That message has already been used. Send it again as a new message.",
    },
    { status: 409 },
  );
}

// Thrown inside the opening transaction, so that everything in it is undone.
class TurnConflict extends Error {
  constructor(readonly conflict: "used" | "busy") {
    super(conflict);
  }
}

class AllowanceUsed extends Error {}

// Runs the user's typed answer and saves it as the reply to their message.
async function answerApprovals(
  uid: string,
  conversationId: string,
  turnId: string,
  model: string,
  waiting: ApprovalView[],
  decision: Decision,
  timing: ReplyTiming,
  end: () => void,
) {
  const outcomes: NonNullable<Awaited<ReturnType<typeof decideApproval>>>[] = [];
  try {
    for (const { id } of waiting) {
      const row = await findApproval(uid, id);
      const outcome = row && (await decideApproval(uid, row, decision));
      if (outcome) outcomes.push(outcome);
    }
    const reply =
      [...new Set(outcomes.map((outcome) => outcome.text))].join("\n") ||
      "That request has expired. Ask again.";
    await saveMessage(uid, conversationId, turnId, "assistant", [{ type: "text", text: reply }], reply);
    await finishTurn(turnId, { status: "done", timing: timing.times() });
    console.log(timing.line({ turnId, model, status: "done" }));

    const stream = new ReadableStream({
      start(controller) {
        sse(controller, "meta", { conversationId, turnId, model });
        for (const { approval } of outcomes) sse(controller, "approval", approval);
        sse(controller, "text", { delta: reply });
        sse(controller, "done", { mutated: outcomes.some((o) => o.changed), saved: true });
        controller.close();
      },
    });
    return new Response(stream, { headers: SSE_HEADERS });
  } catch (error) {
    await finishTurn(turnId, { status: "failed", errorCode: "unknown" });
    throw error;
  } finally {
    end();
  }
}

export function POST(req: Request) {
  return countTrips((trips) => reply(req, createReplyTiming(trips)));
}

async function reply(req: Request, timing: ReplyTiming) {
  const session = await getScopedSession(req.headers);
  timing.mark("auth");
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const uid = session.user.id;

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

  // Checked for the chosen model's own provider, before anything is saved.
  const modelId = resolveModelId(body.model);
  const provider = providerForModel(modelId);
  if (!isChatConfigured(provider)) {
    const { name, envKey } = CHAT_PROVIDERS[provider];
    return NextResponse.json(
      {
        error:
          provider === "groq"
            ? "Chat is not configured. Set GROQ_API_KEY in the environment."
            : `${name} is not configured. Set ${envKey} in the environment, or pick another model.`,
      },
      { status: 503 },
    );
  }

  const [cipher, saved] = await Promise.all([
    userCipher(uid),
    body.trackers ? getPreferencesForUser(uid) : null,
  ]);
  // Only what the user has allowed, whatever the request asks for. Null for a
  // client that knows only tasks.
  const allowed: Tracker[] | null = saved && ["tasks", ...saved.preferences.chat.trackers];
  const timeZone = knownTimeZone(body.timeZone);

  const limit = dailyLimit();

  // Everything the reply needs before the model is called, in one transaction:
  // fewer database trips, and a refused request leaves nothing behind. Null when
  // the chat is not the user's.
  const open = () =>
    db.transaction(async (tx) => {
      let convId = body.conversationId;
      if (convId) {
        await expireStaleTurns(convId, tx);
        // Also the ownership check.
        const owned = await tx
          .update(conversations)
          .set({ updatedAt: new Date() })
          .where(and(eq(conversations.id, convId), eq(conversations.userId, uid)))
          .returning({ id: conversations.id });
        if (!owned.length) return null;
      } else {
        const title = deriveConversationTitle(body.message);
        const [created] = await tx
          .insert(conversations)
          .values({ title, titleEnc: cipher.text(CONVERSATION, "title", title), userId: uid })
          .returning({ id: conversations.id });
        convId = created.id;
      }

      const started = await startTurn(convId, modelId, body.turnId, tx);
      if ("conflict" in started) throw new TurnConflict(started.conflict);

      // A plain "yes" or "no" to a change that is waiting is answered without the
      // model. Any other message drops what was waiting. An older app cannot show
      // a change that is not a delete, so its "yes" is not an answer to one.
      const pending = body.conversationId ? await pendingApprovals(uid, convId, tx) : [];
      const waiting = body.trackers ? pending : pending.filter((approval) => !approval.action);
      const answer = waiting.length ? typedAnswer(body.message, waiting) : null;
      const answering = answer !== null;
      if (!answering && pending.length) await cancelPending(convId, tx);

      // Read before this message joins the chat.
      const finishedEarlier =
        body.retry && body.conversationId
          ? await loadFinished(tx, cipher, convId, body.message)
          : [];

      await saveMessages(
        uid,
        convId,
        started.id,
        [{ role: "user", content: [{ type: "text", text: body.message }], text: body.message }],
        tx,
      );
      // An answer to a waiting delete asks nothing of the AI.
      const used = answering ? 0 : await countReply(tx, uid);
      if (limit && used > limit) throw new AllowanceUsed();

      const history = answering ? [] : await loadHistory(tx, cipher, convId);
      const opened = allowed
        ? openAtStart({ allowed, page: body.page, history, enabledTools: body.enabledTools })
        : (["tasks"] as Tracker[]);

      return {
        allowance: runningLow(used, limit),
        convId,
        turnId: started.id,
        waiting,
        answer,
        finishedEarlier,
        history,
        opened,
        tasks: !answering && opened.includes("tasks") ? await buildWorkspaceContext(uid, tx) : "",
      };
    });

  let opened: Awaited<ReturnType<typeof open>>;
  for (let attempt = 0; ; attempt += 1) {
    try {
      opened = await open();
      break;
    } catch (error) {
      if (error instanceof AllowanceUsed) {
        return NextResponse.json({ error: usedUpMessage(limit) }, { status: 429 });
      }
      if (!(error instanceof TurnConflict)) throw error;
      // The same request again: answer with the turn it already made.
      const turn = body.turnId ? await findTurn(uid, body.turnId) : undefined;
      if (turn) return existingTurn(turn);
      if (error.conflict !== "busy" || attempt > 0 || !body.conversationId) {
        return refuse(error.conflict);
      }
      await releaseStoppedTurn(body.conversationId);
    }
  }
  if (!opened) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }
  const { allowance, convId, turnId, waiting, answer, finishedEarlier, history, tasks } = opened;
  const openTrackers = opened.opened;
  timing.mark("load");

  // The reply ends on Stop, not when the page closes. Installed apps send no
  // turn id and have no Stop request, so for them leaving still stops it.
  const abort = new AbortController();
  if (!body.turnId) {
    const leave = () => {
      abort.abort();
      void requestStop(turnId).catch(() => undefined);
    };
    if (req.signal.aborted) leave();
    else req.signal.addEventListener("abort", leave, { once: true });
  }
  const stopWatch = watchStop(() => isStopRequested(turnId), abort);
  // Keeps the server working after the response is gone.
  let finished = () => {};
  after(new Promise<void>((resolve) => (finished = resolve)));

  if (answer) {
    return answerApprovals(uid, convId, turnId, modelId, waiting, answer, timing, () => {
      stopWatch.end();
      finished();
    });
  }

  const today = localDate(body.timeZone);
  let taskDeletes = 0;
  const alreadyDone = repeatGuard(finishedEarlier);
  const gate: Gate = async (name, input) => {
    const before = alreadyDone(name, input);
    if (before !== null) return { content: before };
    const held = await describeChange(name, input, { uid, today, timeZone });
    if (held && "error" in held) return { content: held.error.content, isError: true };
    const earlier = name === "delete_task" ? taskDeletes++ : 0;
    if (!held && !needsApproval(name, earlier)) return null;
    if (held) {
      const approval = await createApproval(uid, convId, name, input, held.about, timeZone, today);
      return {
        approval,
        content: body.approvals
          ? "Not done yet. The user is being shown a button for this. Do not call it again; say in one sentence that it is waiting for them."
          : `Not done yet. Ask the user to reply "yes" to confirm: ${held.about.title} (${held.about.detail}). Do not call it again.`,
      };
    }
    const args = input as Record<string, unknown>;
    const about = await describeDelete(uid, name, args);
    if (!about) return null;
    const approval = await createApproval(uid, convId, name, args, about);
    return {
      approval,
      content: body.approvals
        ? "Not deleted yet. The user is being shown a Delete button for this. Do not call it again; say in one sentence that it is waiting for them."
        : `Not deleted yet. Ask the user to reply "yes" to confirm: ${about.title} (${about.detail}). Do not call it again.`,
    };
  };

  // Every tool the user left on, every time: a follow-up such as "yes" needs the
  // same actions as the request before it. Older apps' autoSelect is ignored.
  const toolRuntime = createToolRuntime(
    uid,
    body.enabledTools,
    stopWatch.check,
    today,
    gate,
    allowed
      ? {
          allowed,
          open: openTrackers,
          describe: (tracker) => describeTracker(uid, tracker, allowed),
          timeZone,
        }
      : undefined,
  );
  const canAct = Object.keys(toolRuntime.tools).length > 0;
  const system = buildSystemPrompt(canAct, Boolean(allowed));
  const stream = new ReadableStream({
    async start(controller) {
      const recorder = createTurnRecorder(
        (messages) => saveMessages(uid, convId, turnId, messages),
        toolRuntime.calls,
        () => asked,
      );
      let status: TurnEnd["status"] = "failed";
      let errorCode: string | null = null;
      let answeredBy: string | null = null;
      // The model asked last: the one an error or a step's tokens belong to.
      let asked = modelId;
      try {
        sse(controller, "meta", { conversationId: convId, turnId, model: modelId });
        // Read outside the opening transaction, which has one connection.
        const snapshots = await Promise.all(
          openTrackers.map((tracker) => (tracker === "tasks" ? tasks : trackerSnapshot(uid, tracker))),
        );
        const messages = withContext(
          history,
          contextBlock(snapshots.join("\n\n"), {
            timeZone: body.timeZone,
            cards: body.approvals,
            transactions: Boolean(allowed),
            note: retryNote(finishedEarlier),
          }),
        );
        timing.mark("firstEvent");
        if (allowance) sse(controller, "allowance", allowance);
        // Text from a later step starts a new paragraph. Put in the stream so
        // that installed apps, which only append, show it too.
        let wrote = false;
        let newStep = false;

        const model = resilientModel(getChatModel(body.model), {
          backup: backupFor(modelId),
          onWaiting: (seconds) => {
            timing.waiting();
            sse(controller, "waiting", { seconds });
          },
          onSwitch: (id) => {
            answeredBy = id;
            sse(controller, "model", { model: id });
          },
          onTry: (backupId) => {
            timing.waited();
            asked = backupId ?? modelId;
          },
        });
        const result = streamText({
          model,
          // Retries are ours (lib/ai/resilient-model.ts), so they can be shown.
          maxRetries: 0,
          system,
          messages,
          tools: canAct ? toolRuntime.tools : undefined,
          providerOptions: chatProviderOptions(modelId),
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
          abortSignal: abort.signal,
          // Stop is also honoured between steps.
          prepareStep: async ({ stepNumber }) => {
            // Nothing can have asked a reply this new to stop.
            if (stepNumber > 0) await stopWatch.check();
            abort.signal.throwIfAborted();
            // Grows when the model opens another tracker.
            return allowed ? { activeTools: toolRuntime.activeTools() } : undefined;
          },
          onStepEnd: (step) => recorder.stepEnd(step),
        });

        for await (const part of result.fullStream) {
          switch (part.type) {
            case "text-delta":
              recorder.text(part.text);
              timing.mark("firstWord");
              sse(controller, "text", { delta: wrote && newStep ? `\n\n${part.text}` : part.text });
              wrote = true;
              newStep = false;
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
              const result = raw.slice(0, resultLimit(part.toolName));
              if (record) timing.action(record.name, record.durationMs);
              sse(controller, "tool", {
                state: "end",
                id: part.toolCallId,
                name: part.toolName,
                ok: part.type === "tool-result" && !toolRuntime.failed.has(part.toolCallId),
                durationMs: record?.durationMs ?? null,
                result,
                resultTruncated: result.length < raw.length || Boolean(record?.resultTruncated),
                approval: record?.approval,
              });
              break;
            }
            case "finish-step":
              recorder.stepRead();
              newStep = true;
              break;
            case "error":
              throw part.error;
            default:
              break;
          }
        }

        // A stopped stream ends without an error.
        abort.signal.throwIfAborted();

        // Every step is saved as it ends; this waits for those writes.
        const steps = await result.steps;
        await recorder.complete(steps);
        status = "done";

        if (steps.length >= MAX_STEPS) {
          errorCode = "action_limit";
          sse(controller, "error", { message: errorMessage(errorCode, provider) });
        }

        // saved: the reply is stored, so the message counts as answered.
        sse(controller, "done", { mutated: toolRuntime.didMutate(), saved: true });
      } catch (error) {
        status = abort.signal.aborted ? "stopped" : "failed";
        if (status === "failed") {
          errorCode = streamErrorCode(error, providerForModel(asked));
          // The error itself holds the whole request: messages, amounts and all.
          console.error(`Chat stream failed (${errorCode}, ${error instanceof Error ? error.name : "unknown"})`);
        }
        // A running action finishes first, so that it is saved with the rest.
        await toolRuntime.settled();
        await recorder.interrupt().catch((cause) => console.error("Could not save the reply:", cause));
        if (errorCode) {
          const busy = errorCode === "rate_limit" || errorCode === "overloaded";
          const message = errorMessage(errorCode, providerForModel(asked));
          sse(controller, "error", {
            message: busy ? `${message} ${doneSummary(toolRuntime.calls)}` : message,
          });
        }
        sse(controller, "done", { mutated: toolRuntime.didMutate(), status });
      } finally {
        await Promise.all([
          finishTurn(turnId, {
            status,
            errorCode,
            backupModel: answeredBy,
            timing: timing.times(),
            ...recorder.usage,
          }).catch((cause) => console.error("Could not close the chat turn:", cause)),
          addTokens(db, uid, recorder.usageByModel).catch((cause) =>
            console.error("Could not count the reply's tokens:", cause),
          ),
        ]);
        console.log(timing.line({ turnId, model: answeredBy ?? modelId, status }));
        stopWatch.end();
        finished();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}

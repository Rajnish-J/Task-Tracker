import { APICallError, type LanguageModelV4, type LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { wrapLanguageModel, type LanguageModel } from "ai";

// Waiting for a busy AI happens here rather than inside the SDK, so the user can
// be told (CHAT-LIMIT-02), and so a reply can move to the backup model between
// two steps (CHAT-LIMIT-05). Only the request for a step is ever repeated: no
// action has run for it yet, so none can run twice.

// The most one reply waits, in all. The route itself is limited to 120 s.
export const MAX_WAIT_MS = 60_000;
// A longer wait than this goes to the backup at once.
export const SWITCH_AFTER_SECONDS = 30;
const DEFAULT_LIMIT_WAIT_SECONDS = 20;

export type Backup = {
  id: string;
  model: LanguageModel;
  providerOptions?: LanguageModelV4CallOptions["providerOptions"];
};

// Worth trying again: the limit, an overloaded or failing server, no connection.
function isBusy(error: unknown): error is APICallError {
  if (!APICallError.isInstance(error) || !error.isRetryable) return false;
  const status = error.statusCode;
  return status === undefined || status === 429 || status >= 500;
}

// How long the provider asks us to wait, wherever it says so.
export function retryAfterSeconds(error: APICallError): number | null {
  const headers = error.responseHeaders ?? {};
  const ms = Number(headers["retry-after-ms"]);
  if (ms > 0) return Math.ceil(ms / 1000);
  const seconds = Number(headers["retry-after"]);
  if (seconds > 0) return Math.ceil(seconds);
  const said = `${error.message} ${error.responseBody ?? ""}`;
  // Groq: "try again in 7m12.5s". Gemini: "retryDelay": "37s".
  const groq = /try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i.exec(said);
  if (groq && (groq[1] || groq[2] || groq[3])) {
    return Math.ceil(Number(groq[1] ?? 0) * 3600 + Number(groq[2] ?? 0) * 60 + Number(groq[3] ?? 0));
  }
  const gemini = /"retryDelay":\s*"([\d.]+)s"/.exec(said);
  return gemini ? Math.ceil(Number(gemini[1])) : null;
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}

export function resilientModel(
  primary: LanguageModel,
  {
    backup,
    onWaiting,
    onSwitch,
    onTry,
  }: {
    backup: Backup | null;
    onWaiting: (seconds: number) => void;
    // The backup has answered for the first time.
    onSwitch: (modelId: string) => void;
    // Before each request: the backup's id, or null for the chosen model.
    onTry?: (backupId: string | null) => void;
  },
): LanguageModel {
  let spare = backup;
  // Once set, it answers the rest of the reply.
  let switched: Backup | null = null;
  let announced = false;
  let waited = 0;

  return wrapLanguageModel({
    model: primary as LanguageModelV4,
    middleware: {
      specificationVersion: "v4",
      wrapStream: async ({ doStream, params }) => {
        for (let tries = 0; ; ) {
          try {
            onTry?.(switched?.id ?? null);
            if (!switched) return await doStream();
            const result = await (switched.model as LanguageModelV4).doStream({
              ...params,
              providerOptions: switched.providerOptions,
            });
            // Said only now: a backup that is itself broken answered nothing.
            if (!announced) onSwitch(switched.id);
            announced = true;
            return result;
          } catch (error) {
            if (params.abortSignal?.aborted) throw error;
            if (!isBusy(error)) {
              if (!switched) throw error;
              // The backup itself is broken: go back to waiting for the first.
              switched = spare = null;
              tries = 0;
              continue;
            }
            const limited = error.statusCode === 429;
            const seconds =
              retryAfterSeconds(error) ?? (limited ? DEFAULT_LIMIT_WAIT_SECONDS : 2 ** (tries + 1));
            if (spare && !switched && (seconds > SWITCH_AFTER_SECONDS || tries > 0)) {
              switched = spare;
              tries = 0;
              continue;
            }
            if (waited + seconds * 1000 > MAX_WAIT_MS) throw error;
            waited += seconds * 1000;
            tries += 1;
            onWaiting(seconds);
            await sleep(seconds * 1000, params.abortSignal);
          }
        }
      },
    },
  });
}

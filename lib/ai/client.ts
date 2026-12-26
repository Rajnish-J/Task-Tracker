import { createGoogle, type GoogleLanguageModelOptions } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

import {
  CHAT_PROVIDERS,
  DEFAULT_MODEL_ID,
  isKnownModelId,
  modelMetaFor,
  type ChatProviderId,
} from "@/lib/ai/model-catalog";
import { createScriptedModel, isScriptedAiEnabled } from "@/lib/ai/scripted-model";

// Lazy singletons so importing this module never throws when an API key is
// absent — routes check isChatConfigured() first and return a clean 503.
let groq: ReturnType<typeof createGroq> | null = null;
let gemini: ReturnType<typeof createGoogle> | null = null;

// Each provider needs only its own key: a deployment without a Gemini key keeps
// chatting on Groq, and the other way round.
export function isChatConfigured(provider: ChatProviderId = "groq") {
  return Boolean(process.env[CHAT_PROVIDERS[provider].envKey]);
}

// Which model a request actually runs on. Validating the client's choice
// against the catalog is load-bearing rather than belt-and-braces: the SDK's
// GroqChatModelId union ends in `(string & {})`, so TypeScript will not stop an
// arbitrary string from the browser reaching the provider. An unknown id falls
// back to the default instead of failing the request, so a stale tab still works.
//
// GROQ_MODEL is operator input, not client input, and is trusted verbatim — a
// deployment may legitimately run a Groq model this catalog has never heard of.
export function resolveModelId(requested?: string): string {
  if (requested && isKnownModelId(requested)) return requested;
  return process.env.GROQ_MODEL || DEFAULT_MODEL_ID;
}

// An id outside the catalog can only have come from GROQ_MODEL, so it is Groq's.
export function providerForModel(modelId: string): ChatProviderId {
  return modelMetaFor(modelId)?.provider ?? "groq";
}

export function getChatModel(requested?: string): LanguageModel {
  const modelId = resolveModelId(requested);
  if (isScriptedAiEnabled()) return createScriptedModel(modelId);
  if (providerForModel(modelId) === "gemini") {
    // Passed explicitly: the SDK would otherwise look for
    // GOOGLE_GENERATIVE_AI_API_KEY.
    gemini ??= createGoogle({ apiKey: process.env.GEMINI_API_KEY });
    // Same LanguageModelV4 interface, but the package brings a newer nested copy
    // of its type definitions than `ai` uses, which TypeScript treats as distinct.
    return gemini(modelId) as LanguageModel;
  }
  // createGroq() reads GROQ_API_KEY from the environment itself. The singleton
  // is per-key, not per-model, so it stays correct across models.
  groq ??= createGroq();
  return groq(modelId);
}

// Takes over a reply when the chosen model is limited or down (CHAT-LIMIT-05).
// CHAT_BACKUP_MODEL names another one, or "off".
export const DEFAULT_BACKUP_MODEL_ID = "gemini-3.5-flash-lite";

export function backupFor(modelId: string) {
  const id = process.env.CHAT_BACKUP_MODEL || DEFAULT_BACKUP_MODEL_ID;
  if (id === modelId || !isKnownModelId(id) || !isChatConfigured(providerForModel(id))) return null;
  return { id, model: getChatModel(id), providerOptions: chatProviderOptions(id) };
}

// Extra request options for a model; undefined for Groq, whose requests are
// sent exactly as they were before Gemini was added.
export function chatProviderOptions(modelId: string) {
  const thinkingLevel = modelMetaFor(modelId)?.thinkingLevel;
  if (!thinkingLevel) return undefined;
  const google: GoogleLanguageModelOptions = { thinkingConfig: { thinkingLevel } };
  return { google };
}

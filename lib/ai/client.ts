import { createGroq } from "@ai-sdk/groq";

import { DEFAULT_MODEL_ID, isKnownModelId } from "@/lib/ai/model-catalog";

// Lazy singleton so importing this module never throws when the API key is
// absent — routes check isChatConfigured() first and return a clean 503.
let provider: ReturnType<typeof createGroq> | null = null;

export function isChatConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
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

export function getChatModel(modelId?: string) {
  // createGroq() reads GROQ_API_KEY from the environment itself. The singleton
  // is per-key, not per-model, so it stays correct across models.
  provider ??= createGroq();
  return provider(resolveModelId(modelId));
}

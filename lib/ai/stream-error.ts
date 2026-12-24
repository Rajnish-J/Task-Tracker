import { APICallError, LoadAPIKeyError } from "@ai-sdk/provider";
import { RetryError } from "ai";

import { CHAT_PROVIDERS, type ChatProviderId } from "@/lib/ai/model-catalog";

// Turns a provider failure into something a user can act on. Retryable errors
// arrive wrapped in a RetryError once the SDK gives up, so the underlying
// APICallError has to be unwrapped or every rate limit reads as "went wrong".
export function describeStreamError(error: unknown, provider: ChatProviderId): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  const { name, envKey } = CHAT_PROVIDERS[provider];

  if (LoadAPIKeyError.isInstance(cause)) {
    return `The ${name} API key is missing or invalid — check ${envKey}.`;
  }
  if (APICallError.isInstance(cause)) {
    if (
      cause.statusCode === 401 ||
      cause.statusCode === 403 ||
      // Google answers 400, not 401, for a malformed or revoked key.
      (provider === "gemini" && cause.statusCode === 400 && /api key/i.test(cause.message))
    ) {
      return `The ${name} API key was rejected — check ${envKey}.`;
    }
    if (cause.statusCode === 429) {
      if (provider === "gemini") {
        // Counted per Google project and per model, so every user shares it.
        return "Gemini's free-tier limit for this model was reached. Wait a minute and try again, or pick another model — daily limits reset at midnight Pacific time.";
      }
      // Groq meters tokens per minute, and a tool-heavy turn resends the whole
      // history on every step, so this is the limit users actually hit.
      return "Groq rate-limited this request (tokens per minute). Wait a few seconds and try again, or start a new chat so less history is resent.";
    }
    if (provider === "gemini" && cause.statusCode === 503) {
      return "This Gemini model is overloaded right now. Try again shortly, or pick another model.";
    }
    return `The AI service returned an error (${cause.statusCode ?? "unknown"}).`;
  }
  return "Something went wrong while generating a reply.";
}

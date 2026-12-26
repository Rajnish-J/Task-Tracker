import { APICallError, LoadAPIKeyError } from "@ai-sdk/provider";
import { RetryError } from "ai";

import { CHAT_PROVIDERS, type ChatProviderId } from "@/lib/ai/model-catalog";

// Turns a provider failure into something a user can act on. A turn stores only
// the code, so the same sentence can be shown again when the chat is reopened
// without keeping anything the provider said.
export function streamErrorCode(error: unknown, provider: ChatProviderId): string {
  // Retryable errors arrive wrapped in a RetryError once the SDK gives up, so
  // the underlying APICallError has to be unwrapped or every rate limit reads
  // as "went wrong".
  const cause = RetryError.isInstance(error) ? error.lastError : error;

  if (LoadAPIKeyError.isInstance(cause)) return "key_missing";
  if (!APICallError.isInstance(cause)) return "unknown";
  if (
    cause.statusCode === 401 ||
    cause.statusCode === 403 ||
    // Google answers 400, not 401, for a malformed or revoked key.
    (provider === "gemini" && cause.statusCode === 400 && /api key/i.test(cause.message))
  ) {
    return "key_rejected";
  }
  if (cause.statusCode === 429) return "rate_limit";
  if (provider === "gemini" && cause.statusCode === 503) return "overloaded";
  return `provider_${cause.statusCode ?? "unknown"}`;
}

export function errorMessage(code: string, provider: ChatProviderId): string {
  const { name, envKey } = CHAT_PROVIDERS[provider];
  switch (code) {
    case "key_missing":
      return `The ${name} API key is missing or invalid — check ${envKey}.`;
    case "key_rejected":
      return `The ${name} API key was rejected — check ${envKey}.`;
    case "rate_limit":
      // Gemini's limit is counted per Google project and per model, so every
      // user shares it. Groq meters tokens per minute, and a tool-heavy turn
      // resends the whole history on every step.
      return provider === "gemini"
        ? "Gemini's free-tier limit for this model was reached. Wait a minute and try again, or pick another model — daily limits reset at midnight Pacific time."
        : "Groq rate-limited this request (tokens per minute). Wait a few seconds and try again, or start a new chat so less history is resent.";
    case "overloaded":
      return "This Gemini model is overloaded right now. Try again shortly, or pick another model.";
    case "action_limit":
      return "I hit my action limit for one message — please continue in a new message.";
    case "interrupted":
      return "The reply was cut off before it finished.";
    default:
      return code.startsWith("provider_")
        ? `The AI service returned an error (${code.slice("provider_".length)}).`
        : "Something went wrong while generating a reply.";
  }
}

export function describeStreamError(error: unknown, provider: ChatProviderId): string {
  return errorMessage(streamErrorCode(error, provider), provider);
}

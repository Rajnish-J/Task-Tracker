// Client-safe model metadata (no server imports), mirroring tool-catalog.ts —
// shared by the model picker and by the server, which validates the requested
// model id against this list before it ever reaches the provider.

export type ChatProviderId = "groq" | "gemini";

// `envKey` is only the variable's name, shown when the key is missing. The
// value never leaves the server. Prices are stamped so a stale number is
// obvious rather than quietly wrong.
export const CHAT_PROVIDERS: Record<
  ChatProviderId,
  { name: string; envKey: string; pricesAsOf: string }
> = {
  groq: { name: "Groq", envKey: "GROQ_API_KEY", pricesAsOf: "2026-09-14" },
  gemini: { name: "Gemini", envKey: "GEMINI_API_KEY", pricesAsOf: "2026-12-24" },
};

export type ChatModelMeta = {
  id: string;
  label: string;
  provider: ChatProviderId;
  description: string;
  // Tokens.
  contextWindow: number;
  // USD per 1M tokens.
  inputPricePerMTok: number;
  outputPricePerMTok: number;
  // Whether the model accepts a caller-supplied tool list. A model without it
  // can still chat, but every board action this app offers would fail.
  supportsTools: boolean;
  // Served on the provider's free tier; the prices above are then the paid list
  // price, not what this app is charged.
  freeTier?: boolean;
  // Something the user should know before sending data to this model.
  notice?: string;
  // Reasoning effort to request. Left unset to use the model's own default.
  thinkingLevel?: "low";
};

// Re-check list prices when `pricesAsOf` ages:
//   https://groq.com/pricing
//   https://ai.google.dev/gemini-api/docs/pricing

// Google's free-tier terms, and every request carries a workspace snapshot.
const GEMINI_FREE_NOTICE =
  "Free tier: Google may use your messages and workspace data to improve its products. Avoid it for sensitive content.";

export const DEFAULT_MODEL_ID = "openai/gpt-oss-120b";

export const MODEL_CATALOG: ChatModelMeta[] = [
  {
    id: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    provider: "groq",
    description:
      "The best reasoning available on Groq, and the sensible default here. Handles tool calling reliably enough for multi-step board edits.",
    contextWindow: 131_072,
    inputPricePerMTok: 0.15,
    outputPricePerMTok: 0.75,
    supportsTools: true,
  },
  {
    id: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B",
    provider: "groq",
    description:
      "Noticeably faster and cheaper, and fine for single-step asks. Weaker at chaining several tool calls in one turn, so complex edits may need splitting up.",
    contextWindow: 131_072,
    inputPricePerMTok: 0.075,
    outputPricePerMTok: 0.3,
    supportsTools: true,
  },
  {
    id: "groq/compound",
    label: "Compound",
    provider: "groq",
    // Compound is Groq's agentic system, which brings its own server-side tools
    // (web search, code execution) rather than accepting ours. It is listed so
    // the picker matches the reference, but selecting it disables board actions
    // instead of letting every tool call fail. Note the id is outside
    // @ai-sdk/groq's GroqChatModelId union — it type-checks only because that
    // union ends in (string & {}), so confirm it against Groq's model list
    // before relying on it.
    description:
      "Groq's agentic system, which supplies its own built-in tools. It does not accept this app's board tools, so it can answer questions but cannot create, move or edit anything.",
    contextWindow: 131_072,
    inputPricePerMTok: 0.15,
    outputPricePerMTok: 0.75,
    supportsTools: false,
  },
  // Gemini: only models that are free of charge and accept this app's tools.
  // Carbon, Neon and Pro are listed by the API for a free key but are paid-only.
  // Helium, 3.8 Flash and 3.6 Flash are free too, but were overloaded or took
  // 20s+ per step when tested on 2026-12-24.
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "gemini",
    description:
      "Google's Gemini 4 model with adjustable reasoning. A good pick for multi-step board edits and long pasted notes.",
    contextWindow: 1_048_576,
    inputPricePerMTok: 1.5,
    outputPricePerMTok: 7.5,
    supportsTools: true,
    freeTier: true,
    notice: GEMINI_FREE_NOTICE,
    thinkingLevel: "low",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    provider: "gemini",
    description:
      "The quickest Gemini model here. Best for short questions and single-step edits.",
    contextWindow: 1_048_576,
    inputPricePerMTok: 0.3,
    outputPricePerMTok: 2.5,
    supportsTools: true,
    freeTier: true,
    notice: GEMINI_FREE_NOTICE,
  },
];

export function formatContextWindow(tokens: number): string {
  return tokens >= 1_048_576
    ? `${Math.round(tokens / 1_048_576)}M context`
    : `${Math.round(tokens / 1024)}K context`;
}

export function modelMetaFor(id: string): ChatModelMeta | undefined {
  return MODEL_CATALOG.find((model) => model.id === id);
}

export function isKnownModelId(id: string): boolean {
  return MODEL_CATALOG.some((model) => model.id === id);
}

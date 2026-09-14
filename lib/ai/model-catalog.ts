// Client-safe model metadata (no server imports), mirroring tool-catalog.ts —
// shared by the model picker and by the server, which validates the requested
// model id against this list before it ever reaches the provider.

export type ChatModelMeta = {
  id: string;
  label: string;
  provider: string;
  description: string;
  // Tokens.
  contextWindow: number;
  // USD per 1M tokens.
  inputPricePerMTok: number;
  outputPricePerMTok: number;
  // Whether the model accepts a caller-supplied tool list. A model without it
  // can still chat, but every board action this app offers would fail.
  supportsTools: boolean;
};

// Groq's list prices change; stamp them so a stale number is obvious rather
// than quietly wrong. Re-check at https://groq.com/pricing when this ages.
export const PRICES_AS_OF = "2026-09-14";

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
];

export function modelMetaFor(id: string): ChatModelMeta | undefined {
  return MODEL_CATALOG.find((model) => model.id === id);
}

export function isKnownModelId(id: string): boolean {
  return MODEL_CATALOG.some((model) => model.id === id);
}

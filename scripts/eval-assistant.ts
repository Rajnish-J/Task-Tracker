// Scores the assistant on lib/ai/eval/phrases.ts with the real model. No action
// runs: only the first tool it asks for is read. Run by hand before a release:
//   npm run chat:eval -- [model id] [number of phrases]
import { generateText, type ModelMessage, type ToolSet } from "ai";

import { chatProviderOptions, getChatModel, resolveModelId } from "@/lib/ai/client";
import { contextBlock, withContext } from "@/lib/ai/context";
import { actionOf } from "@/lib/ai/eval/classify";
import { BOARD, PHRASES, SNAPSHOT, type Phrase } from "@/lib/ai/eval/phrases";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { createToolRuntime } from "@/lib/ai/tool-set";

const modelId = resolveModelId(process.argv[2]);
const count = Number(process.argv[3]) || PHRASES.length;

// The real definitions, with nothing behind them.
const tools: ToolSet = Object.fromEntries(
  Object.entries(createToolRuntime("eval").tools).map(([name, tool]) => [
    name,
    { ...tool, execute: undefined },
  ]),
) as ToolSet;

function history({ before = [], say }: Phrase): ModelMessage[] {
  const messages: ModelMessage[] = before.flatMap((turn, index): ModelMessage[] => {
    if (turn.assistant !== "BOARD") {
      return [
        { role: "user", content: turn.user },
        { role: "assistant", content: turn.assistant },
      ];
    }
    const call = { toolCallId: `read${index}`, toolName: "get_project_board" };
    return [
      { role: "user", content: turn.user },
      { role: "assistant", content: [{ type: "tool-call", ...call, input: { projectId: "p_web" } }] },
      { role: "tool", content: [{ type: "tool-result", ...call, output: { type: "text", value: BOARD } }] },
      { role: "assistant", content: "Website has four tasks: three in To Do and one in progress." },
    ];
  });
  messages.push({ role: "user", content: say });
  return withContext(messages, contextBlock(SNAPSHOT, { timeZone: "UTC", cards: true, now: new Date("2027-03-01T09:00:00Z") }));
}

// Waits out the provider's limits rather than counting them as wrong answers.
async function ask(phrase: Phrase) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await generateText({
        model: getChatModel(modelId),
        system: buildSystemPrompt(),
        messages: history(phrase),
        tools,
        temperature: 0,
        maxRetries: 0,
        providerOptions: chatProviderOptions(modelId),
      });
    } catch (error) {
      const { statusCode, responseHeaders } = error as {
        statusCode?: number;
        responseHeaders?: Record<string, string>;
      };
      if (attempt >= 6 || (statusCode !== 429 && statusCode !== 503)) throw error;
      const seconds = Number(responseHeaders?.["retry-after"]) || 20;
      if (seconds > 300) throw new Error(`The daily limit is used up: retry in ${seconds} s.`);
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
    }
  }
}

async function main() {
  let right = 0;
  let asked = 0;
  let tokens = 0;
  for (const phrase of PHRASES.slice(0, count)) {
    let got: string;
    try {
      const result = await ask(phrase);
      tokens += result.usage.totalTokens ?? 0;
      const [call] = result.toolCalls;
      got = call ? actionOf(call.toolName, call.input as Record<string, unknown>) : "none";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // A rejected tool call is the model's mistake; anything else stops the run.
      if (!/tool|schema|parse/i.test(message)) {
        console.error(`Stopped after ${asked}: ${message}`);
        break;
      }
      got = "invalid call";
    }
    asked += 1;
    const ok = phrase.want.includes(got);
    if (ok) right += 1;
    console.log(`${ok ? "ok  " : "MISS"} ${phrase.say}${ok ? "" : `  → ${got}, wanted ${phrase.want.join(" or ")}`}`);
  }
  console.log(`\n${modelId}: ${right}/${asked} (${asked ? Math.round((100 * right) / asked) : 0}%), ${tokens} tokens`);
  process.exit(asked ? 0 : 1);
}

void main();

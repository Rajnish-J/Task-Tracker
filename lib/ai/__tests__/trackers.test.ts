import type { ModelMessage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { contextBlock, knownTimeZone } from "@/lib/ai/context";
import { trackerAsked } from "@/lib/ai/client/messages";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { describeTracker, openAtStart } from "@/lib/ai/trackers";
import { getFinanceSettingsForUser } from "@/lib/finance/data";
import { getHealthProfileForUser } from "@/lib/health/data";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/finance/data");
vi.mock("@/lib/health/data");

const used = (...calls: [string, object?][]): ModelMessage[] => [
  {
    role: "assistant",
    content: calls.map(([toolName, input = {}], at) => ({ type: "tool-call", toolCallId: `${at}`, toolName, input })),
  },
];
const every = ["tasks", "health", "finance"] as const;

beforeEach(() => vi.clearAllMocks());

describe("the trackers open from the start", () => {
  it("are the one on screen, or tasks", () => {
    expect(openAtStart({ allowed: every, page: "finance", history: [] })).toEqual(["finance"]);
    expect(openAtStart({ allowed: every, history: [] })).toEqual(["tasks"]);
  });

  it("include those the chat has used", () => {
    expect(openAtStart({ allowed: every, page: "tasks", history: used(["save_water"]) })).toEqual(["tasks", "health"]);
    expect(openAtStart({ allowed: every, page: "health", history: used(["open_tracker", { tracker: "finance" }]) })).toEqual([
      "health",
      "finance",
    ]);
  });

  it("never include one that is not allowed, whatever the page or the history", () => {
    expect(
      openAtStart({ allowed: ["tasks"], page: "finance", history: used(["get_accounts"], ["save_water"]) }),
    ).toEqual(["tasks"]);
  });

  it("leave out one whose tools are all off", () => {
    expect(openAtStart({ allowed: every, page: "health", history: [], enabledTools: ["find_tasks"] })).toEqual(["tasks"]);
  });
});

describe("opening a tracker", () => {
  it("reads nothing without permission, and tells the chat to ask for it", async () => {
    for (const tracker of ["health", "finance"] as const) {
      const { content } = await describeTracker("u", tracker, ["tasks"]);
      expect(trackerAsked({ name: "open_tracker", result: content })).toBe(tracker);
    }
    expect(getFinanceSettingsForUser).not.toHaveBeenCalled();
    expect(getHealthProfileForUser).not.toHaveBeenCalled();
  });

  it("says when the tracker has not been set up", async () => {
    const { content } = await describeTracker("u", "finance", every);
    expect(content).toContain("/finance/setup");
    expect(trackerAsked({ name: "open_tracker", result: content })).toBeUndefined();
  });
});

describe("the instructions", () => {
  it("say nothing of the other trackers to an app that knows only tasks", () => {
    expect(buildSystemPrompt()).not.toMatch(/open_tracker|Finance|Health/);
    expect(buildSystemPrompt(true, true)).toMatch(/open_tracker/);
    expect(contextBlock("S", { cards: true })).not.toContain("find_transactions");
  });
});

it("ignores a time zone that does not exist", () => {
  expect([knownTimeZone("Asia/Kolkata"), knownTimeZone("Mars/Base"), knownTimeZone()]).toEqual(["Asia/Kolkata", null, null]);
});

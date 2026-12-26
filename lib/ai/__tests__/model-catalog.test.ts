import { describe, expect, it } from "vitest";

import { resolveModelId } from "@/lib/ai/client";
import { DEFAULT_MODEL_ID, MODEL_CATALOG } from "@/lib/ai/model-catalog";

describe("the model list", () => {
  it("offers only models that can act on the board", () => {
    expect(MODEL_CATALOG.filter((model) => !model.supportsTools)).toEqual([]);
  });

  it("answers a saved Compound choice with the default model", () => {
    expect(resolveModelId("groq/compound")).toBe(DEFAULT_MODEL_ID);
  });
});

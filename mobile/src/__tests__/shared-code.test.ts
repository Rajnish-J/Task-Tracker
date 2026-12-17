import { moneySchema } from "@/lib/finance/schemas";
import type { MetaResponse } from "@/lib/api/contracts";

describe("shared-code bridge", () => {
  it("validates a form value with the web's Zod schema", () => {
    expect(moneySchema.parse("1,00,000")).toBe(10_000_000);
    const bad = moneySchema.safeParse("1.234");
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0].message).toMatch(/rupees and paise/);
  });

  it("imports API contract types", () => {
    const meta: MetaResponse = { apiVersion: 1, minAppVersion: "0.1.0", apkUrl: null };
    expect(meta.apiVersion).toBe(1);
  });
});

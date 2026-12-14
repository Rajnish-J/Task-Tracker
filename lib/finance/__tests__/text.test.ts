import { describe, expect, it } from "vitest";

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { categoryKey, DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import { normalizeFinanceName } from "@/lib/finance/text";

describe("normalizeFinanceName", () => {
  it("strips emoji so a prefixed name matches the plain one", () => {
    expect(normalizeFinanceName("🍜 Food")).toBe("food");
    expect(normalizeFinanceName("🧘🏼 Health")).toBe("health");
    expect(normalizeFinanceName("🏋️ Fitness")).toBe("fitness");
    expect(normalizeFinanceName("Gifts 🎁")).toBe("gifts");
    expect(normalizeFinanceName("👨‍👩‍👧 Family")).toBe("family");
  });

  it("lowercases, trims and collapses whitespace", () => {
    expect(normalizeFinanceName("  Snacks ")).toBe("snacks");
    expect(normalizeFinanceName("snacks")).toBe(normalizeFinanceName("Snacks"));
    expect(normalizeFinanceName("Eating\t  out")).toBe("eating out");
  });

  it("keeps punctuation and digits", () => {
    expect(normalizeFinanceName("Taxi /  Auto")).toBe("taxi / auto");
    expect(normalizeFinanceName("Wi-Fi")).toBe("wi-fi");
    expect(normalizeFinanceName("Food & Dining")).toBe("food & dining");
    expect(normalizeFinanceName("Jio 5G")).toBe("jio 5g");
  });

  it("returns an empty string for emoji-only input", () => {
    expect(normalizeFinanceName("💰")).toBe("");
  });
});

describe("DEFAULT_CATEGORIES", () => {
  it("has no duplicate keys, so the seed's unique index never collides with itself", () => {
    const keys = DEFAULT_CATEGORIES.flatMap((category) => [
      categoryKey(category.kind, category.name),
      ...category.subcategories.map((sub) => categoryKey(category.kind, category.name, sub)),
    ]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps emoji in icon, never in the name", () => {
    for (const category of DEFAULT_CATEGORIES) {
      expect(normalizeFinanceName(category.name)).toBe(category.name.toLowerCase());
      expect(category.icon).not.toBe("");
      for (const sub of category.subcategories) {
        expect(normalizeFinanceName(sub)).toBe(sub.toLowerCase());
      }
    }
  });

  it("names fit the length limit", () => {
    for (const category of DEFAULT_CATEGORIES) {
      expect(category.name.length).toBeLessThanOrEqual(FINANCE_LIMITS.maxNameLength);
    }
  });
});

describe("categoryKey", () => {
  it("keys subcategories by their parent, so repeated names stay distinct", () => {
    expect(categoryKey("expense", "🧳 Travel", "Accessories")).toBe("expense:travel › accessories");
    expect(categoryKey("expense", "Fitness", "Accessories")).not.toBe(
      categoryKey("expense", "Personal Care", "Accessories"),
    );
    expect(categoryKey("income", "Other income")).toBe("income:other income");
  });
});

describe("FINANCE_LIMITS", () => {
  it("caps amounts at ₹1 crore in paise", () => {
    expect(FINANCE_LIMITS.maxAmountMinor).toBe(1_00_00_000 * 100);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { addYearsIso, todayIso } from "../dates";
import { parseFoodImport } from "../food-import";
import { logDateIssue } from "../rules";
import { waterLogSchema } from "../validation";

// Spec 10 HT-VALID-05: the same small catalog as a CSV (with a BOM, CRLF line
// ends, a quoted comma and a trace value) and as JSON. Both must give the same
// three good rows and the same two rejected ones.

const FIXTURES = join(__dirname, "fixtures");
const csv = readFileSync(join(FIXTURES, "foods-sample.csv"), "utf8");
const json = readFileSync(join(FIXTURES, "foods-sample.json"), "utf8");

describe("food import fixtures", () => {
  it("really are a BOM + CRLF file", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("\r\n");
  });

  for (const [format, payload] of [
    ["csv", csv],
    ["json", json],
  ] as const) {
    it(`parses the ${format} sample`, () => {
      const result = parseFoodImport(payload, format);
      expect(result.rows.map((row) => row.name)).toEqual(["Dal, tadka", "Idli", "Masala chai"]);
      expect(result.rows[0].aliases).toEqual(["arhar dal", "yellow dal"]);
      expect(result.rows[1].sodiumMg).toBe(0);
      expect(result.rows[2].baseUnit).toBe("ml");
      expect(result.errors).toHaveLength(2);
      expect(result.errors.map((issue) => issue.message).join(" ")).toMatch(/Name/);
      expect(result.errors.map((issue) => issue.message).join(" ")).toMatch(/Sugar can't be more than total carbs/);
    });
  }

  it("gives the same foods and values for both formats", () => {
    const pick = (rows: ReturnType<typeof parseFoodImport>["rows"]) =>
      rows.map((row) => ({
        name: row.name,
        category: row.category,
        baseUnit: row.baseUnit,
        servingSizeG: row.servingSizeG,
        calories: row.calories,
        proteinG: row.proteinG,
        carbsG: row.carbsG,
        sugarG: row.sugarG,
        fatG: row.fatG,
        sodiumMg: row.sodiumMg,
        aliases: row.aliases,
      }));
    expect(pick(parseFoodImport(json, "json").rows)).toEqual(pick(parseFoodImport(csv, "csv").rows));
  });
});

describe("date boundaries with a frozen clock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("follows the user's timezone across midnight", () => {
    // 18:45 UTC on Dec 31 is already Jan 1 in Kolkata (UTC+5:30).
    vi.setSystemTime(new Date("2026-12-31T18:45:00Z"));
    expect(todayIso("UTC")).toBe("2026-12-31");
    expect(todayIso("Asia/Kolkata")).toBe("2027-01-01");
    expect(todayIso("America/Los_Angeles")).toBe("2026-12-31");
  });

  it("lets a log on the new day in Kolkata through, but not one day later", () => {
    vi.setSystemTime(new Date("2026-12-31T18:45:00Z"));
    const today = todayIso("Asia/Kolkata");
    expect(waterLogSchema(today).safeParse({ amountMl: "250", logDate: "2027-01-01" }).success).toBe(true);
    expect(waterLogSchema(today).safeParse({ amountMl: "250", logDate: "2027-01-02" }).success).toBe(false);
  });

  it("keeps the 5-year window steady across a DST change", () => {
    // US clocks go forward on 2026-03-08.
    vi.setSystemTime(new Date("2026-03-08T10:30:00Z"));
    const today = todayIso("America/New_York");
    expect(today).toBe("2026-03-08");
    expect(addYearsIso(today, -5)).toBe("2021-03-08");
    expect(logDateIssue("2021-03-08", today)).toBeNull();
    expect(logDateIssue("2021-03-07", today)).not.toBeNull();
  });

  it("moves Feb 29 to Feb 28 five years back", () => {
    vi.setSystemTime(new Date("2028-02-29T12:00:00Z"));
    expect(addYearsIso(todayIso("UTC"), -5)).toBe("2023-02-28");
  });
});

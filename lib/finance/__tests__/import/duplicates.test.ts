import { describe, expect, it } from "vitest";

import {
  assignFingerprints,
  classifyDuplicates,
  normalizedDescription,
  type ExistingTxn,
  type FingerprintInput,
} from "@/lib/finance/import/duplicates";

const base: FingerprintInput = {
  date: "2026-08-01",
  kind: "expense",
  amountMinor: 5000,
  accountId: "bank",
  toAccountId: null,
  description: "Snacks",
};
const row = (patch: Partial<FingerprintInput> = {}): FingerprintInput => ({ ...base, ...patch });
const existing = (patch: Partial<ExistingTxn> = {}): ExistingTxn => ({
  id: "t1",
  date: "2026-08-01",
  kind: "expense",
  amountMinor: 5000,
  accountId: "bank",
  description: "x",
  ...patch,
});

describe("assignFingerprints", () => {
  it("is stable and ignores description case, emoji and spacing", () => {
    const [a] = assignFingerprints([row()]);
    expect(assignFingerprints([row()])[0]).toBe(a);
    expect(assignFingerprints([row({ description: "🍜  snacks " })])[0]).toBe(a);
    expect(normalizedDescription(" 🍜  Snacks ")).toBe("snacks");
  });

  it("changes with any field", () => {
    const [a] = assignFingerprints([row()]);
    for (const patch of [{ date: "2026-08-02" }, { amountMinor: 5001 }, { accountId: "cash" }, { kind: "income" as const }, { description: "Tea" }, { toAccountId: "cash" }]) {
      expect(assignFingerprints([row(patch)])[0]).not.toBe(a);
    }
  });

  it("gives identical rows in one file different fingerprints", () => {
    const fingerprints = assignFingerprints([row(), row(), row()]);
    expect(new Set(fingerprints).size).toBe(3);
    // And the same file twice gives the same list.
    expect(assignFingerprints([row(), row(), row()])).toEqual(fingerprints);
  });
});

describe("classifyDuplicates", () => {
  const rows = [row(), row({ amountMinor: 7000 })];
  const fingerprints = assignFingerprints(rows);

  it("marks every row new against an empty database", () => {
    const result = classifyDuplicates({ rows, fingerprints, knownFingerprints: new Set(), existing: [] });
    expect(result.map((r) => r.status)).toEqual(["new", "new"]);
  });

  it("skips rows whose fingerprint is stored: importing twice inserts 0", () => {
    const result = classifyDuplicates({ rows, fingerprints, knownFingerprints: new Set(fingerprints), existing: [] });
    expect(result.map((r) => r.status)).toEqual(["already_imported", "already_imported"]);
  });

  it("flags a same account, kind and amount within one day as a possible duplicate", () => {
    const run = (patch: Partial<ExistingTxn>) =>
      classifyDuplicates({ rows: [row()], fingerprints: ["f"], knownFingerprints: new Set(), existing: [existing(patch)] })[0];
    expect(run({ date: "2026-07-31" }).status).toBe("possible_duplicate");
    expect(run({ date: "2026-08-02" }).status).toBe("possible_duplicate");
    expect(run({ date: "2026-08-03" }).status).toBe("new");
    expect(run({ amountMinor: 5001 }).status).toBe("new");
    expect(run({ accountId: "cash" }).status).toBe("new");
    expect(run({ kind: "income" }).status).toBe("new");
  });

  it("never flags identical rows within the same file", () => {
    const twins = [row(), row()];
    const result = classifyDuplicates({ rows: twins, fingerprints: assignFingerprints(twins), knownFingerprints: new Set(), existing: [] });
    expect(result.map((r) => r.status)).toEqual(["new", "new"]);
  });

  it("an edited transaction (fingerprint cleared) shows as a possible duplicate, not a silent re-insert", () => {
    const result = classifyDuplicates({
      rows: [row()],
      fingerprints: assignFingerprints([row()]),
      knownFingerprints: new Set(), // cleared by the edit
      existing: [existing({ description: "edited" })],
    });
    expect(result[0].status).toBe("possible_duplicate");
  });
});

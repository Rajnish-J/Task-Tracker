import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import { openMetric, openProfile, sealMetric, sealProfile } from "@/lib/health/sealing";
import { fieldCipher } from "@/lib/security/cipher";
import { configureCrypto, ownerCipher, type StoredKey } from "@/lib/security/crypto";

const rows = new Map<string, StoredKey>();
beforeEach(() => {
  rows.clear();
  const master = randomBytes(32);
  configureCrypto({
    masterKeys: { activeVersion: () => 1, get: () => master },
    store: {
      get: async (o) => rows.get(o.id) ?? null,
      insertIfAbsent: async (o, k) => void (rows.has(o.id) || rows.set(o.id, k)),
    },
  });
});

const cipher = async () => fieldCipher(await ownerCipher({ type: "user", id: "u1" }));

describe("health sealing", () => {
  it("seals only the keys it is given", async () => {
    const c = await cipher();
    expect(Object.keys(sealProfile(c, { targetWeightKg: 70 }))).toEqual(["targetWeightKgEnc"]);
    expect(Object.keys(sealMetric(c, { weightKg: 70, notes: null }))).toEqual(["weightKgEnc", "notesEnc"]);
  });

  it("a profile round-trips and prefers ciphertext over a stale plaintext column", async () => {
    const c = await cipher();
    const enc = sealProfile(c, { dateOfBirth: "1990-04-02", heightCm: 171.5, currentWeightKg: 72.4, targetWeightKg: null });
    const row = {
      dateOfBirth: "stale", heightCm: 1, currentWeightKg: 1, targetWeightKg: null,
      dateOfBirthEnc: null, heightCmEnc: null, currentWeightKgEnc: null, targetWeightKgEnc: null, ...enc,
    };
    expect(openProfile(c, row)).toMatchObject({ dateOfBirth: "1990-04-02", heightCm: 171.5, currentWeightKg: 72.4, targetWeightKg: null });
  });

  it("a metric falls back to plaintext for rows not yet backfilled", async () => {
    const c = await cipher();
    const legacy = {
      weightKg: 80, bodyFatPct: 20, waistCm: null, chestCm: null, hipCm: null, notes: "old",
      weightKgEnc: null, bodyFatPctEnc: null, waistCmEnc: null, chestCmEnc: null, hipCmEnc: null, notesEnc: null,
    };
    expect(openMetric(c, legacy)).toMatchObject({ weightKg: 80, bodyFatPct: 20, notes: "old" });
    const sealed = { ...legacy, notes: null, ...sealMetric(c, { notes: "new note", weightKg: 79.5 }) };
    expect(openMetric(c, sealed)).toMatchObject({ weightKg: 79.5, notes: "new note" });
  });
});

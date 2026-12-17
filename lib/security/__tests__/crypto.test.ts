import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import {
  CryptoError,
  blindIndex,
  clearKeyCache,
  configureCrypto,
  decryptField,
  decryptNumber,
  encryptField,
  encryptNumber,
  envMasterKeys,
  getDataKey,
  isEncrypted,
  unwrapDataKey,
  wrapDataKey,
  type DataKeyStore,
  type MasterKeyProvider,
  type Owner,
  type StoredKey,
} from "../crypto";

const alice: Owner = { type: "user", id: "alice" };
const bob: Owner = { type: "user", id: "bob" };
const team: Owner = { type: "team", id: "t1" };

function memoryStore() {
  const rows = new Map<string, StoredKey>();
  const store: DataKeyStore = {
    async get(o) {
      return rows.get(`${o.type}:${o.id}`) ?? null;
    },
    async insertIfAbsent(o, k) {
      const id = `${o.type}:${o.id}`;
      if (!rows.has(id)) rows.set(id, k);
    },
  };
  return { rows, store };
}

function providerOf(keys: Record<number, Buffer>, active: number): MasterKeyProvider {
  return { activeVersion: () => active, get: (v) => keys[v] ?? envMasterKeys.get(v) };
}

let mem: ReturnType<typeof memoryStore>;
beforeEach(() => {
  mem = memoryStore();
  configureCrypto({ masterKeys: providerOf({ 1: randomBytes(32), 2: randomBytes(32) }, 1), store: mem.store });
});

describe("encryptField / decryptField", () => {
  it("round-trips and uses the enc1 envelope", async () => {
    const ct = await encryptField(alice, "T.c", "héllo ₹ 100");
    expect(isEncrypted(ct)).toBe(true);
    expect(ct).not.toContain("llo");
    expect(await decryptField(alice, "T.c", ct)).toBe("héllo ₹ 100");
  });

  it("uses a fresh IV each time", async () => {
    expect(await encryptField(alice, "T.c", "x")).not.toBe(await encryptField(alice, "T.c", "x"));
  });

  it("fails on edited ciphertext", async () => {
    const ct = await encryptField(alice, "T.c", "secret");
    const raw = Buffer.from(ct.slice(5), "base64url");
    raw[14] ^= 1;
    await expect(decryptField(alice, "T.c", "enc1:" + raw.toString("base64url"))).rejects.toThrow(CryptoError);
  });

  it("fails for the wrong owner and the wrong column", async () => {
    const ct = await encryptField(alice, "T.c", "secret");
    await getDataKey(bob);
    await expect(decryptField(bob, "T.c", ct)).rejects.toThrow(CryptoError);
    await expect(decryptField(alice, "T.other", ct)).rejects.toThrow(CryptoError);
  });

  it("rejects non-envelope and truncated values", async () => {
    await expect(decryptField(alice, "T.c", "plain")).rejects.toThrow(CryptoError);
    await getDataKey(alice);
    await expect(decryptField(alice, "T.c", "enc1:AAAA")).rejects.toThrow(CryptoError);
  });

  it("does not leak plaintext in errors", async () => {
    const ct = await encryptField(alice, "T.c", "TOPSECRET");
    const err = await decryptField(bob, "T.c", ct).catch((e: Error) => e);
    expect(String((err as Error).message)).not.toContain("TOPSECRET");
  });

  it("does not create a key when decrypting for an owner with none", async () => {
    const ct = await encryptField(alice, "T.c", "x");
    clearKeyCache();
    await expect(decryptField({ type: "user", id: "nobody" }, "T.c", ct)).rejects.toThrow(CryptoError);
    expect(mem.rows.has("user:nobody")).toBe(false);
  });
});

describe("numbers", () => {
  it("round-trips decimals and negatives", async () => {
    for (const n of [0, 12.34, -5000.5, 1e9]) {
      expect(await decryptNumber(alice, "T.n", await encryptNumber(alice, "T.n", n))).toBe(n);
    }
  });
  it("rejects non-finite input and non-numeric plaintext", async () => {
    await expect(encryptNumber(alice, "T.n", NaN)).rejects.toThrow(CryptoError);
    await expect(decryptNumber(alice, "T.n", await encryptField(alice, "T.n", "abc"))).rejects.toThrow(CryptoError);
  });
});

describe("key hierarchy", () => {
  it("creates one key per owner, reused after cache clear", async () => {
    await encryptField(alice, "T.c", "a");
    await encryptField(team, "T.c", "a");
    expect(mem.rows.size).toBe(2);
    const first = mem.rows.get("user:alice")!.wrappedKey;
    clearKeyCache();
    await encryptField(alice, "T.c", "b");
    expect(mem.rows.get("user:alice")!.wrappedKey).toBe(first);
  });

  it("a wrapped key can't be moved to another owner", async () => {
    const k = randomBytes(32);
    const stored = wrapDataKey(alice, k);
    expect(unwrapDataKey(alice, stored).equals(k)).toBe(true);
    expect(() => unwrapDataKey(bob, stored)).toThrow(CryptoError);
  });

  it("rotation: re-wrapping under a new master version keeps data readable", async () => {
    const ct = await encryptField(alice, "T.c", "keep me");
    const stored = mem.rows.get("user:alice")!;
    expect(stored.kekVersion).toBe(1);
    const rewrapped = wrapDataKey(alice, unwrapDataKey(alice, stored), 2);
    mem.rows.set("user:alice", rewrapped);
    clearKeyCache();
    expect(rewrapped.kekVersion).toBe(2);
    expect(await decryptField(alice, "T.c", ct)).toBe("keep me");
  });

  it("a deleted key makes ciphertext unreadable (crypto-shred)", async () => {
    const ct = await encryptField(alice, "T.c", "gone");
    mem.rows.delete("user:alice");
    clearKeyCache();
    await expect(decryptField(alice, "T.c", ct)).rejects.toThrow(CryptoError);
  });
});

describe("blindIndex", () => {
  it("is deterministic per owner+column and differs across them", async () => {
    const a1 = await blindIndex(alice, "T.name", "cash");
    expect(await blindIndex(alice, "T.name", "cash")).toBe(a1);
    expect(await blindIndex(alice, "T.name", "bank")).not.toBe(a1);
    expect(await blindIndex(alice, "T.other", "cash")).not.toBe(a1);
    expect(await blindIndex(bob, "T.name", "cash")).not.toBe(a1);
    expect(a1).not.toContain("cash");
  });
});

describe("envMasterKeys", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    for (const k of Object.keys(process.env)) if (k.startsWith("ENCRYPTION_")) delete process.env[k];
  });
  const restore = () => {
    for (const k of Object.keys(process.env)) if (k.startsWith("ENCRYPTION_")) delete process.env[k];
    Object.assign(process.env, Object.fromEntries(Object.entries(saved).filter(([k]) => k.startsWith("ENCRYPTION_"))));
  };

  it("picks the highest version, or a pinned one", () => {
    process.env.ENCRYPTION_MASTER_KEY_V1 = randomBytes(32).toString("base64");
    process.env.ENCRYPTION_MASTER_KEY_V3 = randomBytes(32).toString("base64");
    expect(envMasterKeys.activeVersion()).toBe(3);
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    expect(envMasterKeys.activeVersion()).toBe(1);
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "x";
    expect(() => envMasterKeys.activeVersion()).toThrow(CryptoError);
    restore();
  });

  it("errors when missing or the wrong size", () => {
    expect(() => envMasterKeys.activeVersion()).toThrow(CryptoError);
    expect(() => envMasterKeys.get(1)).toThrow(CryptoError);
    process.env.ENCRYPTION_MASTER_KEY_V1 = Buffer.alloc(16).toString("base64");
    expect(() => envMasterKeys.get(1)).toThrow(CryptoError);
    restore();
  });
});

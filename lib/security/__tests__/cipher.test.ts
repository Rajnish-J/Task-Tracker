import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import { fieldCipher } from "../cipher";
import { configureCrypto, ownerCipher, type StoredKey } from "../crypto";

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

describe("fieldCipher", () => {
  it("round-trips text, numbers and json, and keeps null", async () => {
    const f = fieldCipher(await ownerCipher({ type: "user", id: "u" }));
    expect(f.text("T", "a", null)).toBeNull();
    expect(f.openText("T", "a", f.text("T", "a", "hi"), "x")).toBe("hi");
    expect(f.openNumber("T", "n", f.number("T", "n", -12.5), 0)).toBe(-12.5);
    expect(f.openJson("T", "j", f.json("T", "j", [{ a: 1 }]), null)).toEqual([{ a: 1 }]);
    expect(f.json("T", "j", null)).toBeNull();
  });

  it("falls back to plaintext when there is no ciphertext", async () => {
    const f = fieldCipher(await ownerCipher({ type: "user", id: "u" }));
    expect(f.openText("T", "a", null, "plain")).toBe("plain");
    expect(f.openNumber("T", "n", undefined, "42")).toBe(42);
    expect(f.openNumber("T", "n", null, null)).toBeNull();
    expect(f.openJson("T", "j", null, [1])).toEqual([1]);
  });

  it("binds ciphertext to its column and rejects non-finite numbers", async () => {
    const f = fieldCipher(await ownerCipher({ type: "user", id: "u" }));
    const ct = f.text("T", "a", "secret");
    expect(() => f.openText("T", "b", ct, null)).toThrow();
    expect(() => f.number("T", "n", NaN)).toThrow();
  });

  it("blind index is deterministic and column-scoped", async () => {
    const f = fieldCipher(await ownerCipher({ type: "user", id: "u" }));
    expect(f.blind("T", "nb", "cash")).toBe(f.blind("T", "nb", "cash"));
    expect(f.blind("T", "nb", "cash")).not.toBe(f.blind("T", "other", "cash"));
    expect(f.blind("T", "nb", null)).toBeNull();
  });
});

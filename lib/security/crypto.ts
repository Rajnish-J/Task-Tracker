// Field-level encryption at rest (AND-SEC-01).
//
// Hierarchy: master key (env, versioned) wraps one random data key per owner
// (user or team, table "DataKey"); the data key encrypts that owner's fields
// with AES-256-GCM. Each value carries a random 96-bit IV and is bound by AAD
// to its owner and `table.column`, so ciphertext can't be moved elsewhere.
// Plaintext and key material are never logged or placed in error messages.
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";

export const ENVELOPE_PREFIX = "enc1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const CACHE_TTL_MS = 60_000;

export type OwnerType = "user" | "team";
export type Owner = { type: OwnerType; id: string };

export type StoredKey = { wrappedKey: string; kekVersion: number };

/** Where wrapped data keys live. The default store is the DataKey table. */
export interface DataKeyStore {
  get(owner: Owner): Promise<StoredKey | null>;
  /** Insert if absent; must not overwrite an existing key. */
  insertIfAbsent(owner: Owner, key: StoredKey): Promise<void>;
}

/** Where master keys come from. Swap for a KMS-backed provider later. */
export interface MasterKeyProvider {
  activeVersion(): number;
  get(version: number): Buffer;
}

export class CryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CryptoError";
  }
}

/** Reads ENCRYPTION_MASTER_KEY_V<n> (base64, 32 bytes). Active = highest, or ENCRYPTION_ACTIVE_KEY_VERSION. */
export const envMasterKeys: MasterKeyProvider = {
  activeVersion() {
    const pinned = process.env.ENCRYPTION_ACTIVE_KEY_VERSION;
    if (pinned) {
      const n = Number(pinned);
      if (!Number.isInteger(n) || n < 1) throw new CryptoError("ENCRYPTION_ACTIVE_KEY_VERSION must be a positive integer");
      return n;
    }
    const versions = Object.keys(process.env)
      .map((k) => /^ENCRYPTION_MASTER_KEY_V(\d+)$/.exec(k)?.[1])
      .filter((v): v is string => Boolean(v) && Boolean(process.env[`ENCRYPTION_MASTER_KEY_V${v}`]))
      .map(Number);
    if (versions.length === 0) throw new CryptoError("No ENCRYPTION_MASTER_KEY_V<n> is set");
    return Math.max(...versions);
  },
  get(version) {
    const raw = process.env[`ENCRYPTION_MASTER_KEY_V${version}`];
    if (!raw) throw new CryptoError(`Master key version ${version} is not configured`);
    const key = Buffer.from(raw, "base64");
    if (key.length !== KEY_BYTES) throw new CryptoError(`Master key version ${version} must be 32 bytes, base64-encoded`);
    return key;
  },
};

let masterKeys: MasterKeyProvider = envMasterKeys;
let store: DataKeyStore | null = null;
const cache = new Map<string, { key: Buffer; at: number }>();

export function configureCrypto(opts: { masterKeys?: MasterKeyProvider; store?: DataKeyStore }) {
  if (opts.masterKeys) masterKeys = opts.masterKeys;
  if (opts.store) store = opts.store;
  cache.clear();
}

export function clearKeyCache() {
  cache.clear();
}

const ownerKey = (o: Owner) => `${o.type}:${o.id}`;

async function getStore(): Promise<DataKeyStore> {
  if (!store) store = (await import("./db-store")).dbDataKeyStore;
  return store;
}

function seal(key: Buffer, plaintext: Buffer, aad: string): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]);
}

function open(key: Buffer, sealed: Buffer, aad: string): Buffer {
  if (sealed.length < IV_BYTES + TAG_BYTES) throw new CryptoError("Ciphertext is malformed");
  const iv = sealed.subarray(0, IV_BYTES);
  const tag = sealed.subarray(sealed.length - TAG_BYTES);
  const ct = sealed.subarray(IV_BYTES, sealed.length - TAG_BYTES);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new CryptoError("Decryption failed");
  }
}

const wrapAad = (o: Owner) => `datakey|${o.type}|${o.id}`;
const fieldAad = (o: Owner, column: string) => `${o.type}|${o.id}|${column}`;

/** Wrap a raw data key under a master key version. Exported for rotation. */
export function wrapDataKey(owner: Owner, dataKey: Buffer, version = masterKeys.activeVersion()): StoredKey {
  const sealed = seal(masterKeys.get(version), dataKey, wrapAad(owner));
  return { wrappedKey: sealed.toString("base64"), kekVersion: version };
}

export function unwrapDataKey(owner: Owner, stored: StoredKey): Buffer {
  return open(masterKeys.get(stored.kekVersion), Buffer.from(stored.wrappedKey, "base64"), wrapAad(owner));
}

/** The owner's data key, created on first use, cached briefly. */
export async function getDataKey(owner: Owner, opts: { create?: boolean } = { create: true }): Promise<Buffer> {
  const id = ownerKey(owner);
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.key;

  const s = await getStore();
  let stored = await s.get(owner);
  if (!stored) {
    if (opts.create === false) throw new CryptoError("No data key for this owner");
    await s.insertIfAbsent(owner, wrapDataKey(owner, randomBytes(KEY_BYTES)));
    stored = await s.get(owner); // re-read: a concurrent request may have won
    if (!stored) throw new CryptoError("Data key could not be created");
  }
  const key = unwrapDataKey(owner, stored);
  cache.set(id, { key, at: Date.now() });
  return key;
}

/** `column` is `table.column`, e.g. "FinanceTransaction.description". */
export async function encryptField(owner: Owner, column: string, plaintext: string): Promise<string> {
  const key = await getDataKey(owner);
  return ENVELOPE_PREFIX + seal(key, Buffer.from(plaintext, "utf8"), fieldAad(owner, column)).toString("base64url");
}

export async function decryptField(owner: Owner, column: string, value: string): Promise<string> {
  if (!isEncrypted(value)) throw new CryptoError("Value is not an enc1 envelope");
  const key = await getDataKey(owner, { create: false });
  const sealed = Buffer.from(value.slice(ENVELOPE_PREFIX.length), "base64url");
  return open(key, sealed, fieldAad(owner, column)).toString("utf8");
}

export function isEncrypted(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(ENVELOPE_PREFIX);
}

export async function encryptNumber(owner: Owner, column: string, n: number): Promise<string> {
  if (!Number.isFinite(n)) throw new CryptoError("Cannot encrypt a non-finite number");
  return encryptField(owner, column, String(n));
}

export async function decryptNumber(owner: Owner, column: string, value: string): Promise<number> {
  const n = Number(await decryptField(owner, column, value));
  if (!Number.isFinite(n)) throw new CryptoError("Decrypted value is not a number");
  return n;
}

/** Deterministic HMAC-SHA256 for equality lookups, keyed per owner and column. */
export async function blindIndex(owner: Owner, column: string, value: string): Promise<string> {
  const dataKey = await getDataKey(owner);
  const key = Buffer.from(hkdfSync("sha256", dataKey, Buffer.alloc(0), "blind-index", KEY_BYTES));
  return createHmac("sha256", key).update(`${column}|${value}`, "utf8").digest("base64url");
}

/**
 * Loads the owner's key once and returns synchronous helpers, so code that
 * handles many rows (ledger sums, exports, searches) doesn't await per field.
 * `column` is the `table.column` AAD label (see `aad()` in protected-columns).
 */
export type OwnerCipher = {
  encrypt(column: string, plaintext: string): string;
  decrypt(column: string, value: string): string;
  blind(column: string, value: string): string;
};

export async function ownerCipher(owner: Owner, opts: { create?: boolean } = { create: true }): Promise<OwnerCipher> {
  const dataKey = await getDataKey(owner, opts);
  const blindKey = Buffer.from(hkdfSync("sha256", dataKey, Buffer.alloc(0), "blind-index", KEY_BYTES));
  return {
    encrypt: (column, plaintext) =>
      ENVELOPE_PREFIX + seal(dataKey, Buffer.from(plaintext, "utf8"), fieldAad(owner, column)).toString("base64url"),
    decrypt(column, value) {
      if (!isEncrypted(value)) throw new CryptoError("Value is not an enc1 envelope");
      return open(dataKey, Buffer.from(value.slice(ENVELOPE_PREFIX.length), "base64url"), fieldAad(owner, column)).toString("utf8");
    },
    blind: (column, value) => createHmac("sha256", blindKey).update(`${column}|${value}`, "utf8").digest("base64url"),
  };
}

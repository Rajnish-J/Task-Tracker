import { AsyncLocalStorage } from "node:async_hooks";

// Per-request "who is this?" for row-level security. Every statement the
// restricted app role runs must carry `app.user_id`; the scoped pool in
// lib/db/index.ts reads it from here.
//
// The holder is created synchronously (enterWith) before the session lookup
// awaits, so the caller's own async chain sees it, and its uid is filled in
// once the session resolves.
export type UserHolder = { uid?: string };

const store = new AsyncLocalStorage<UserHolder>();

// Ids come from our own session table, but they are inlined into SET SQL, so
// anything unexpected is refused outright.
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function assertSafeUserId(uid: string): string {
  if (!SAFE_ID.test(uid)) throw new Error("Invalid user id for database scope");
  return uid;
}

// Call synchronously, before the first await of the resolving function.
export function beginUserContext(): UserHolder {
  const existing = store.getStore();
  if (existing) return existing;
  const holder: UserHolder = {};
  store.enterWith(holder);
  return holder;
}

export function currentUserId(): string | undefined {
  return store.getStore()?.uid;
}

// Explicit scope for code that is not inside a request (cron, scripts, tests).
export function runAsUser<T>(uid: string, fn: () => T): T {
  return store.run({ uid: assertSafeUserId(uid) }, fn);
}

// The statements that put a transaction's rows under a user's policies.
export function scopeStatement(uid: string): string {
  return `select set_config('app.user_id', '${assertSafeUserId(uid)}', true)`;
}

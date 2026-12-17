import { signInSchema, signUpSchema } from "@/app/login/schema";
import { api } from "~/lib/api/client";
import { clearToken, getToken, setToken } from "~/lib/api/token";
import { endSession } from "~/lib/data/session";
import type { MeResponse } from "@/lib/api/contracts";

import { authClient } from "./auth-client";
import { tokenFromCookie } from "./cookie-token";
import { clearAuthStorage, readAuthCookie } from "./storage";

export type AuthResult = { ok: true } | { ok: false; message: string; fieldErrors: Record<string, string> };

const fail = (message: string, fieldErrors: Record<string, string> = {}): AuthResult => ({ ok: false, message, fieldErrors });

function zodFields(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0])] ??= i.message;
  return out;
}

// After a sign-in, make sure the API client has a token (Google returns it in the cookie).
async function ensureToken() {
  if (!(await getToken())) {
    const raw = readAuthCookie();
    const t = tokenFromCookie(raw);
    if (t) await setToken(t);
  }
  return Boolean(await getToken());
}

export async function signInWithEmail(values: { email: string; password: string }): Promise<AuthResult> {
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return fail("Fix the highlighted fields.", zodFields(parsed.error.issues));
  const { error } = await authClient.signIn.email(parsed.data);
  if (error) return fail(error.message ?? "Incorrect email or password.");
  return (await ensureToken()) ? { ok: true } : fail("Sign-in didn't return a session. Try again.");
}

export async function signUpWithEmail(values: {
  name: string; email: string; password: string; confirmPassword: string;
}): Promise<AuthResult> {
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return fail("Fix the highlighted fields.", zodFields(parsed.error.issues));
  const { name, email, password } = parsed.data;
  const { error } = await authClient.signUp.email({ name, email, password });
  if (error) return fail(error.message ?? "Couldn't create the account.");
  return (await ensureToken()) ? { ok: true } : fail("Account created, but sign-in failed. Sign in instead.");
}

// Google through better-auth's Expo flow: opens the browser, comes back on the
// tasktracker:// redirect with the session, which becomes the API token.
export async function signInWithGoogle(): Promise<AuthResult> {
  const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
  if (error) return fail(error.message ?? "Google sign-in failed. Try again.");
  return (await ensureToken()) ? { ok: true } : fail("Google sign-in was cancelled.");
}

// Restore at launch: a stored token that the API still accepts.
export async function restoreSession(): Promise<MeResponse | null> {
  if (!(await getToken())) return null;
  try {
    return await api<MeResponse>("/me");
  } catch {
    return null;
  }
}

// Deletes the account on the server (better-auth's deleteUser). The caller then signs out locally.
export async function deleteAccount(password?: string): Promise<AuthResult> {
  const { error } = await authClient.deleteUser(password ? { password } : {});
  if (error) return fail(error.message ?? "Couldn't delete the account.");
  return { ok: true };
}

// Sign out: tell the server (best effort), then clear token, auth storage and cache.
export async function signOutEverywhere() {
  try {
    await authClient.signOut();
  } catch {
    /* offline: still clear the device */
  }
  await clearToken();
  await clearAuthStorage();
  await endSession();
}

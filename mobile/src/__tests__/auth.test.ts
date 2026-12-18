const mockStore = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));
const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
const mockSocial = jest.fn();
jest.mock("~/lib/auth/auth-client", () => ({
  authClient: {
    signIn: { email: (...a: unknown[]) => mockSignIn(...a), social: (...a: unknown[]) => mockSocial(...a) },
    signUp: { email: (...a: unknown[]) => mockSignUp(...a) },
    signOut: jest.fn().mockResolvedValue({}),
  },
}));

import { restoreSession, signInWithEmail, signInWithGoogle, signOutEverywhere, signUpWithEmail } from "~/lib/auth/actions";

import { authStorage } from "~/lib/auth/storage";
import { tokenFromCookie } from "~/lib/auth/cookie-token";

beforeEach(() => mockStore.clear());

describe("tokenFromCookie", () => {
  it("finds the session token, plain or secure-prefixed", () => {
    expect(tokenFromCookie("a=1; better-auth.session_token=abc.def; b=2")).toBe("abc.def");
    expect(tokenFromCookie("__Secure-better-auth.session_token=xyz")).toBe("xyz");
    expect(tokenFromCookie(JSON.stringify({ "better-auth.session_token": { value: "j.sig" } }))).toBe("j.sig");
    expect(tokenFromCookie("a=1")).toBeNull();
    expect(tokenFromCookie(null)).toBeNull();
  });
});

describe("email auth", () => {
  it("rejects with the web's field messages before calling the server", async () => {
    const r = await signInWithEmail({ email: "nope", password: "short" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.email).toBe("Enter a valid email address");
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("signs in when a token arrives", async () => {
    mockSignIn.mockImplementation(async () => {
      mockStore.set("tasktracker.token", "tok");
      return { error: null };
    });
    expect(await signInWithEmail({ email: "a@b.co", password: "password1" })).toEqual({ ok: true });
  });

  it("surfaces the server's error message", async () => {
    mockSignIn.mockResolvedValue({ error: { message: "Invalid email or password" } });
    const r = await signInWithEmail({ email: "a@b.co", password: "password1" });
    expect(r).toMatchObject({ ok: false, message: "Invalid email or password" });
  });

  it("checks that sign-up passwords match", async () => {
    const r = await signUpWithEmail({ name: "Al", email: "a@b.co", password: "password1", confirmPassword: "different1" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.confirmPassword).toBe("Passwords do not match");
  });
});

describe("google", () => {
  it("uses the cookie the redirect stored as the API token", async () => {
    mockSocial.mockResolvedValue({ error: null });
    await authStorage.setItem("tasktracker-auth_cookie", JSON.stringify({ "better-auth.session_token": { value: "g.sig" } }));
    expect(await signInWithGoogle()).toEqual({ ok: true });
    expect(mockStore.get("tasktracker.token")).toBe("g.sig");
    expect(mockSocial).toHaveBeenCalledWith({ provider: "google", callbackURL: "/" });
  });
});

describe("session", () => {
  it("restores nothing without a token", async () => {
    expect(await restoreSession()).toBeNull();
  });

  it("sign-out leaves no token behind", async () => {
    mockStore.set("tasktracker.token", "tok");
    await signOutEverywhere();
    expect(mockStore.has("tasktracker.token")).toBe(false);
  });
});

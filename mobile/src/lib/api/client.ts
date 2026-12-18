import Constants from "expo-constants";

import type { ApiFailure, ApiResponse } from "@/lib/api/contracts";

import { clearToken, getToken } from "./token";

export const API_URL: string = String(Constants.expoConfig?.extra?.apiUrl ?? "http://10.0.2.2:3000");

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
    readonly status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Called on a 401 so the app can send the person to sign-in (set by the root layout).
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Options = { method?: string; body?: unknown; query?: Record<string, string | number | undefined>; signal?: AbortSignal };

// One typed call into /api/v1. Resolves with `data`, throws ApiError carrying
// the same message and fieldErrors the web shows.
export async function api<T>(path: string, { method = "GET", body, query, signal }: Options = {}): Promise<T> {
  const url = new URL(`/api/v1${path}`, API_URL);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));

  const token = await getToken();
  const headers: Record<string, string> = { Accept: "application/json", "X-Timezone": timezone() };
  if (token) headers.Authorization = `Bearer ${token}`;
  // A FormData body (the food import) sets its own multipart boundary.
  const multipart = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : multipart ? (body as FormData) : JSON.stringify(body), signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw e;
    throw new ApiError("network", "Can't reach the server. Check your connection and try again.");
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    /* non-JSON body */
  }

  if (res.status === 401) {
    await clearToken();
    onUnauthorized();
  }
  if (json && json.ok) return json.data;
  const fail = json as ApiFailure | null;
  throw new ApiError(
    fail?.code ?? "server_error",
    fail?.message ?? "Something went wrong. Try again.",
    fail?.fieldErrors ?? {},
    res.status,
  );
}

export const apiGet = <T>(path: string, query?: Options["query"], signal?: AbortSignal) => api<T>(path, { query, signal });
export const apiPost = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body });
export const apiPatch = <T>(path: string, body?: unknown) => api<T>(path, { method: "PATCH", body });
export const apiPut = <T>(path: string, body?: unknown) => api<T>(path, { method: "PUT", body });
export const apiDelete = <T>(path: string, body?: unknown) => api<T>(path, { method: "DELETE", body });

// A file the server sends as-is (the health export), as text. Errors still arrive as the JSON envelope.
export async function apiText(path: string, query?: Options["query"]): Promise<string> {
  const url = new URL(`/api/v1${path}`, API_URL);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const token = await getToken();
  const headers: Record<string, string> = { "X-Timezone": timezone() };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch {
    throw new ApiError("network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 401) {
    await clearToken();
    onUnauthorized();
  }
  const body = await res.text();
  if (res.ok) return body;
  let fail: ApiFailure | null = null;
  try {
    fail = JSON.parse(body) as ApiFailure;
  } catch {
    /* not JSON */
  }
  throw new ApiError(fail?.code ?? "server_error", fail?.message ?? "Something went wrong. Try again.", fail?.fieldErrors ?? {}, res.status);
}

// The chat routes (/api/chat*) predate /api/v1: they answer with plain JSON or a
// stream, and errors are `{ error }`. This sends the token and checks the status;
// the caller reads the body. `fetchImpl` lets the stream use expo/fetch.
type ChatInit = { method?: string; body?: unknown; signal?: AbortSignal };

export async function chatFetch(path: string, { method = "GET", body, signal }: ChatInit = {}, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const token = await getToken();
  const headers: Record<string, string> = { "X-Timezone": timezone() };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetchImpl(new URL(`/api/chat${path}`, API_URL).toString(), {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.ok) return res;

  if (res.status === 401) {
    await clearToken();
    onUnauthorized();
  }
  const fail = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new ApiError("chat_error", fail?.error ?? "Something went wrong. Try again.", {}, res.status);
}

export const chatApi = async <T>(path: string, init?: ChatInit) => (await chatFetch(path, init)).json() as Promise<T>;

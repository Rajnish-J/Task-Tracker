import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";

import { MutationError } from "@/lib/db/mutations";
import { FinanceValidationError } from "@/lib/finance/errors";
import { ImportError } from "@/lib/finance/import/errors";
import { isValidTimeZone, todayIso } from "@/lib/health/dates";
import { HealthValidationError } from "@/lib/health/errors";

import { type ApiUser, apiFailure, getApiUser, unauthorized } from "./auth";
import type { ApiFieldErrors, ApiResponse } from "./contracts";

// Request bodies above this are refused with 413 (the Excel import route sets
// its own, larger limit).
export const DEFAULT_MAX_BODY_BYTES = 256 * 1024;

const STATUS_BY_CODE: Record<string, number> = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  in_use: 409,
  archived: 409,
  import_changed: 409,
  undo_expired: 410,
  payload_too_large: 413,
  import_file: 422,
  limit: 422,
};

export function statusForCode(code: string): number {
  return STATUS_BY_CODE[code] ?? 400;
}

export function fieldErrorsFromZod(error: z.ZodError): ApiFieldErrors {
  const out: ApiFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// The user's "today" for this request: the X-Timezone header (an IANA name),
// else UTC's today. Replaces the web's `health-tz` cookie.
export function todayForRequest(request: Request): string {
  const zone = request.headers.get("x-timezone");
  return todayIso(isValidTimeZone(zone) ? zone : null);
}

// Turn anything a handler throws into the envelope. Only messages we wrote
// reach the client; anything else is logged and answered generically.
export function errorResponse(error: unknown): NextResponse<ApiResponse<never>> {
  // A handler may throw a ready-made response (a 429 with Retry-After).
  if (error instanceof NextResponse) return error as NextResponse<ApiResponse<never>>;
  if (error instanceof MutationError) {
    return NextResponse.json(apiFailure(error.code, error.message), { status: statusForCode(error.code) });
  }
  // Cores parse their own input, so a bad field arrives here as a ZodError.
  if (error instanceof ZodError) {
    return NextResponse.json(apiFailure("invalid", "Check the highlighted fields.", fieldErrorsFromZod(error)), { status: 400 });
  }
  // A workbook the importer can't read: the message is written for the uploader.
  if (error instanceof ImportError) {
    return NextResponse.json(apiFailure("import_file", error.message, { file: error.message }), { status: 422 });
  }
  if (error instanceof FinanceValidationError || error instanceof HealthValidationError) {
    return NextResponse.json(apiFailure(error.code, error.message, { ...error.fieldErrors }), {
      status: statusForCode(error.code),
    });
  }
  // next/navigation's notFound(), thrown by the shared loaders and resolveSpace.
  const digest = (error as { digest?: unknown } | null)?.digest;
  if (typeof digest === "string" && (digest === "NEXT_NOT_FOUND" || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404"))) {
    return NextResponse.json(apiFailure("not_found", "We couldn't find that."), { status: 404 });
  }
  console.error("[api] unhandled error", error instanceof Error ? error.message : "unknown");
  return NextResponse.json(apiFailure("unknown", "Something went wrong. Please try again."), { status: 500 });
}

export type ApiContext<Q, B> = {
  request: Request;
  user: ApiUser;
  query: Q;
  body: B;
  // The parsed multipart body, for routes declared with `multipart`.
  form: FormData | undefined;
  today: string;
  params: Record<string, string>;
};

type Options<Q extends z.ZodType | undefined, B extends z.ZodType | undefined, T> = {
  query?: Q;
  body?: B;
  maxBodyBytes?: number;
  // Accept a multipart/form-data upload (read as `form`) instead of a JSON body.
  multipart?: boolean;
  // Public routes (like /meta) skip the sign-in check.
  public?: boolean;
  handler: (ctx: ApiContext<Q extends z.ZodType ? z.output<Q> : undefined, B extends z.ZodType ? z.output<B> : undefined>) => Promise<T> | T;
};

// Wrap a route: auth, Zod parsing of query and JSON body, the envelope and the
// error mapping. A new endpoint is the schema plus the handler.
export function apiHandler<Q extends z.ZodType | undefined = undefined, B extends z.ZodType | undefined = undefined, T = unknown>(
  options: Options<Q, B, T>,
) {
  return async (request: Request, routeContext?: { params?: Promise<Record<string, string>> }) => {
    try {
      let user: ApiUser | null = null;
      if (!options.public) {
        user = await getApiUser(request);
        if (!user) return unauthorized();
      }

      let query: unknown;
      if (options.query) {
        const raw = Object.fromEntries(new URL(request.url).searchParams);
        const parsed = options.query.safeParse(raw);
        if (!parsed.success) {
          return NextResponse.json(apiFailure("invalid", "Check the highlighted fields.", fieldErrorsFromZod(parsed.error)), { status: 400 });
        }
        query = parsed.data;
      }

      let body: unknown;
      if (options.body) {
        const limit = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
        const declared = Number(request.headers.get("content-length") ?? 0);
        const text = declared > limit ? null : await request.text();
        if (text === null || new TextEncoder().encode(text).length > limit) {
          return NextResponse.json(apiFailure("payload_too_large", "That request is too large."), { status: 413 });
        }
        let json: unknown;
        try {
          json = text ? JSON.parse(text) : {};
        } catch {
          return NextResponse.json(apiFailure("invalid", "The request body isn't valid JSON."), { status: 400 });
        }
        const parsed = options.body.safeParse(json);
        if (!parsed.success) {
          return NextResponse.json(apiFailure("invalid", "Check the highlighted fields.", fieldErrorsFromZod(parsed.error)), { status: 400 });
        }
        body = parsed.data;
      }

      let form: FormData | undefined;
      if (options.multipart) {
        const limit = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
        const declared = Number(request.headers.get("content-length") ?? 0);
        if (declared > limit) return NextResponse.json(apiFailure("payload_too_large", "That request is too large."), { status: 413 });
        try {
          form = await request.formData();
        } catch {
          return NextResponse.json(apiFailure("invalid", "The request body isn't valid form data."), { status: 400 });
        }
      }

      const data = await options.handler({
        request,
        user: user as ApiUser,
        query: query as never,
        body: body as never,
        form,
        today: todayForRequest(request),
        params: (await routeContext?.params) ?? {},
      });
      return NextResponse.json({ ok: true, data } satisfies ApiResponse<T>);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

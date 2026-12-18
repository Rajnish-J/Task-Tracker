// The one response shape every /api/v1 endpoint returns. It matches what the
// web's server actions return, so the app can reuse the same error handling.
export type ApiFieldErrors = Record<string, string>;

export type ApiSuccess<T> = { ok: true; data: T };

export type ApiFailure = {
  ok: false;
  code: string;
  message: string;
  fieldErrors: ApiFieldErrors;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

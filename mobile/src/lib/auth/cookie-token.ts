// The Expo client keeps the session cookie as JSON ({ name: { value, expires } });
// the bearer plugin wants the signed value of the session-token cookie, sent as
// `Authorization: Bearer <token>`. A plain "name=value; ..." string also works.
export function tokenFromCookie(cookie: string | null | undefined): string | null {
  if (!cookie) return null;
  try {
    const parsed = JSON.parse(cookie) as Record<string, { value?: string }>;
    for (const [name, c] of Object.entries(parsed)) {
      if (/(?:^|__Secure-)better-auth\.session_token$/.test(name) && c?.value) return c.value;
    }
    return null;
  } catch {
    const m = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/.exec(cookie);
    return m ? m[1] : null;
  }
}

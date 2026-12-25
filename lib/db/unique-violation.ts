// The name of the unique constraint an insert ran into, or null for any other
// error. The driver's error may arrive wrapped.
export function uniqueViolation(error: unknown): string | null {
  for (let e = error as { code?: unknown; constraint?: unknown; cause?: unknown } | null | undefined; e; e = e.cause as typeof e) {
    if (e.code === "23505") return String(e.constraint ?? "");
  }
  return null;
}

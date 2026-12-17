import { z } from "zod";

import { HEALTH_LIMITS } from "@/lib/health/constants";
import { HealthValidationError } from "@/lib/health/errors";
import { type ImportInput, readImportFields } from "@/lib/health/food-import-form";
import { checkActivityConsistency } from "@/lib/health/activity";
import { addDaysIso, isValidTimeZone, todayIso } from "@/lib/health/dates";
import { type ActivityLogValues, isoDateSchema, parseFoodForm } from "@/lib/health/validation";

// Health rows come back from the loaders with their sealed `*Enc` columns still
// attached. The app only needs the opened plain fields, so drop the ciphertext.
export function withoutSealed<T extends object>(row: T): Omit<T, `${string}Enc`>;
export function withoutSealed<T extends object>(row: T | null): Omit<T, `${string}Enc`> | null;
export function withoutSealed<T extends object>(row: T | null) {
  if (!row) return null;
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.endsWith("Enc")));
}


// A JSON object body; the health schemas parse it themselves (they take
// today / the latest allowed log date, which depend on the request's zone).
export const healthBody = z.record(z.string(), z.unknown());

// What the web reads from its `health-tz` cookie, taken from X-Timezone: the
// zone (null when missing or unknown), today in it, and the latest date a write
// may use. Without a zone a write may be one day past UTC's today, so a user
// ahead of UTC can still log their own "today".
export function healthClock(request: Request) {
  const header = request.headers.get("x-timezone");
  const timeZone = isValidTimeZone(header) ? header : null;
  const today = todayIso(timeZone);
  return { timeZone, today, latest: timeZone ? today : addDaysIso(todayIso("UTC"), 1) };
}


// The food form posts `aliases` as one comma-separated string and `servings`
// as a JSON string. The API takes real arrays too, so a JSON client doesn't
// have to encode them; both shapes go through the same parseFoodForm. Throws
// the ZodError (a 400 with field errors) when the food is invalid.
export function parseFoodBody(body: Record<string, unknown>) {
  const raw = {
    ...body,
    aliases: Array.isArray(body.aliases) ? body.aliases.join(",") : body.aliases,
    servings: Array.isArray(body.servings) ? JSON.stringify(body.servings) : body.servings,
  };
  const parsed = parseFoodForm(raw);
  if (!parsed.success) throw parsed.error;
  return parsed.data;
}

// `?from=&to=` (inclusive days). `to` defaults to today, `from` to six days
// before it (the web's default week). Use with `rangeFor`.
export const dateRangeQuery = z.object({ from: isoDateSchema.optional(), to: isoDateSchema.optional() });

export function rangeFor(query: { from?: string; to?: string }, today: string): { from: string; to: string } {
  const to = query.to ?? today;
  const from = query.from ?? addDaysIso(to, -6);
  return from <= to ? { from, to } : { from: to, to: from };
}


// Rules that don't block an activity save (an unusually fast cadence).
export function activityWarnings(values: ActivityLogValues): string[] {
  return checkActivityConsistency({
    type: values.type,
    steps: values.steps ?? null,
    durationMin: values.durationMin ?? null,
    distanceKm: values.distanceKm ?? null,
  }).warnings;
}


// The import's multipart request is capped like the web's (2 MB of data) plus
// room for the other fields.
export const IMPORT_MAX_REQUEST_BYTES = HEALTH_LIMITS.food.importMaxBytesApp + 64 * 1024;

// Fields: `file` (a CSV or JSON upload) or `payload` (pasted text), and
// optionally `fileName`, `format`, `defaultSource` and `unit_<nutrient>` hints.
// The file's name and text fill `fileName` and `payload` when those are absent.
export async function readImportForm(form: FormData | undefined): Promise<ImportInput> {
  if (!form) throw new HealthValidationError("invalid", "Send the import as multipart form data.");
  const file = form.get("file");
  let uploaded: string | null = null;
  if (file instanceof File) {
    if (file.size > HEALTH_LIMITS.food.importMaxBytesApp) {
      throw new HealthValidationError("invalid", "The file is too large.", {
        file: "The data is larger than 2 MB. Split it, or use the import script.",
      });
    }
    uploaded = await file.text();
  }
  return readImportFields((name) => {
    if (name === "payload" && uploaded !== null) return uploaded;
    if (name === "fileName" && file instanceof File && !form.get("fileName")) return file.name;
    return form.get(name);
  });
}

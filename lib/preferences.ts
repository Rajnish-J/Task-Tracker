import { z } from "zod";

import { CONSENT_TRACKERS, resolveDisabledTools, type ConsentTracker } from "@/lib/ai/tool-catalog";
import { DEFAULT_MODEL_ID, isKnownModelId } from "@/lib/ai/model-catalog";
import { FONT_OPTIONS } from "@/lib/fonts";

// The user's saved preferences (HT-FIX-05). Stored as one JSON object per user
// in `UserPreference.data`, and mirrored to localStorage on each device so the
// theme and font apply before paint. Pure: no database or browser access.

// Same values as the task Priority enum (lib/db/schema.ts), kept here so client
// code never imports the database schema.
export const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const THEME_VALUES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_VALUES)[number];

const FONT_VALUES = FONT_OPTIONS.map((option) => option.value) as [string, ...string[]];

// On-device reminders in the Android app (Android spec 14). Times are HH:mm, local.
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm.");
const reminderShapes = {
  tasks: z.object({ enabled: z.boolean(), time: clock }).strict(),
  payments: z.object({ enabled: z.boolean(), time: clock }).strict(),
  water: z.object({ enabled: z.boolean(), start: clock, end: clock, everyHours: z.number().int().min(1).max(6) }).strict(),
  quiet: z.object({ enabled: z.boolean(), start: clock, end: clock }).strict(),
};
export type ReminderSettings = { [K in keyof typeof reminderShapes]: z.infer<(typeof reminderShapes)[K]> };

export const DEFAULT_REMINDERS: ReminderSettings = {
  tasks: { enabled: true, time: "09:00" },
  payments: { enabled: true, time: "09:00" },
  water: { enabled: false, start: "09:00", end: "21:00", everyHours: 2 },
  quiet: { enabled: false, start: "22:00", end: "07:00" },
};

export type Preferences = {
  theme: ThemePreference;
  font: string;
  weekStartsOn: 0 | 1;
  taskDefaults: { priority: string; tagId: string | null };
  // `trackers`: those whose data the user lets the assistant send to the AI.
  chat: { model: string; disabledTools: string[]; trackers: ConsentTracker[] };
  reminders: ReminderSettings;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  font: "ubuntu",
  weekStartsOn: 1,
  taskDefaults: { priority: "MEDIUM", tagId: null },
  chat: { model: DEFAULT_MODEL_ID, disabledTools: [], trackers: [] },
  reminders: DEFAULT_REMINDERS,
};

// A change to send: any subset of the keys, one level of nesting.
export const preferencesPatchSchema = z
  .object({
    theme: z.enum(THEME_VALUES),
    font: z.enum(FONT_VALUES),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    taskDefaults: z
      .object({
        priority: z.enum(PRIORITY_VALUES),
        tagId: z.string().min(1).max(64).nullable(),
      })
      .partial()
      .strict(),
    chat: z
      .object({
        model: z.string().refine(isKnownModelId, "Unknown model."),
        disabledTools: z.array(z.string()).max(200),
        trackers: z.array(z.enum(CONSENT_TRACKERS)).max(CONSENT_TRACKERS.length),
        // Still accepted from installed apps, and ignored.
        autoSelect: z.boolean(),
      })
      .partial()
      .strict(),
    // Each kind is sent whole; only the kinds are optional.
    reminders: z.object(reminderShapes).partial().strict(),
  })
  .partial()
  .strict();

export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

// Retired tool names are carried over to the tools that replaced them, and
// names that never existed are dropped.
const cleanTools = resolveDisabledTools;

// Turns whatever is stored into complete, valid preferences: unknown keys and
// invalid values are ignored one by one, so one bad value never resets the rest.
export function resolvePreferences(data: unknown): Preferences {
  const stored = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const result: Preferences = structuredClone(DEFAULT_PREFERENCES);

  const theme = z.enum(THEME_VALUES).safeParse(stored.theme);
  if (theme.success) result.theme = theme.data;
  const font = z.enum(FONT_VALUES).safeParse(stored.font);
  if (font.success) result.font = font.data;
  const week = z.union([z.literal(0), z.literal(1)]).safeParse(stored.weekStartsOn);
  if (week.success) result.weekStartsOn = week.data;

  const defaults = (stored.taskDefaults ?? {}) as Record<string, unknown>;
  const priority = z.enum(PRIORITY_VALUES).safeParse(defaults.priority);
  if (priority.success) result.taskDefaults.priority = priority.data;
  if (typeof defaults.tagId === "string" && defaults.tagId) result.taskDefaults.tagId = defaults.tagId;

  const chat = (stored.chat ?? {}) as Record<string, unknown>;
  if (typeof chat.model === "string" && isKnownModelId(chat.model)) result.chat.model = chat.model;
  if (Array.isArray(chat.disabledTools)) {
    result.chat.disabledTools = cleanTools(chat.disabledTools.filter((name): name is string => typeof name === "string"));
  }
  if (Array.isArray(chat.trackers)) {
    const allowed = chat.trackers;
    result.chat.trackers = CONSENT_TRACKERS.filter((tracker) => allowed.includes(tracker));
  }
  const reminders = (stored.reminders ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(reminderShapes) as (keyof ReminderSettings)[]) {
    const parsed = reminderShapes[key].safeParse(reminders[key]);
    if (parsed.success) result.reminders = { ...result.reminders, [key]: parsed.data };
  }
  return result;
}

// Applies a patch on top of complete preferences (what the client does at once,
// before the server confirms).
export function applyPatch(current: Preferences, patch: PreferencesPatch): Preferences {
  return {
    ...current,
    ...(patch.theme === undefined ? {} : { theme: patch.theme }),
    ...(patch.font === undefined ? {} : { font: patch.font }),
    ...(patch.weekStartsOn === undefined ? {} : { weekStartsOn: patch.weekStartsOn }),
    taskDefaults: { ...current.taskDefaults, ...patch.taskDefaults },
    chat: {
      ...current.chat,
      ...patch.chat,
      disabledTools: patch.chat?.disabledTools ? cleanTools(patch.chat.disabledTools) : current.chat.disabledTools,
    },
    reminders: { ...current.reminders, ...patch.reminders },
  };
}

// Merges two patches (later wins per key), for the debounced save.
export function mergePatches(first: PreferencesPatch, second: PreferencesPatch): PreferencesPatch {
  return {
    ...first,
    ...second,
    ...(first.taskDefaults || second.taskDefaults ? { taskDefaults: { ...first.taskDefaults, ...second.taskDefaults } } : {}),
    ...(first.chat || second.chat ? { chat: { ...first.chat, ...second.chat } } : {}),
    ...(first.reminders || second.reminders ? { reminders: { ...first.reminders, ...second.reminders } } : {}),
  };
}

// True when the stored data holds nothing the user chose.
export function isEmptyStored(data: unknown): boolean {
  return !data || typeof data !== "object" || Object.keys(data as object).length === 0;
}

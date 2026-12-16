import { isKnownModelId } from "@/lib/ai/model-catalog";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { FONT_OPTIONS } from "@/lib/fonts";
import { PRIORITY_VALUES, THEME_VALUES, type PreferencesPatch } from "@/lib/preferences";

// Before HT-FIX-05 every preference lived only in this browser's localStorage.
// This reads whatever valid values are still there, so the first visit after
// the change can upload them instead of resetting the user's choices.
// `read` is localStorage.getItem (a parameter so it can be tested).
export function readLegacyPreferences(read: (key: string) => string | null): PreferencesPatch {
  const patch: PreferencesPatch = {};
  const get = (key: string) => {
    try {
      return read(key);
    } catch {
      return null;
    }
  };

  const theme = get("theme");
  if (theme && (THEME_VALUES as readonly string[]).includes(theme)) patch.theme = theme as PreferencesPatch["theme"];
  const font = get("app-font");
  if (font && FONT_OPTIONS.some((option) => option.value === font)) patch.font = font as PreferencesPatch["font"];
  const week = get("week-starts-on");
  if (week === "0" || week === "1") patch.weekStartsOn = Number(week) as 0 | 1;

  const priority = get("task-defaults.priority");
  const tagId = get("task-defaults.tagId");
  const taskDefaults: NonNullable<PreferencesPatch["taskDefaults"]> = {};
  if (priority && (PRIORITY_VALUES as readonly string[]).includes(priority)) {
    taskDefaults.priority = priority as (typeof PRIORITY_VALUES)[number];
  }
  if (tagId) taskDefaults.tagId = tagId;
  if (Object.keys(taskDefaults).length > 0) patch.taskDefaults = taskDefaults;

  const chat: NonNullable<PreferencesPatch["chat"]> = {};
  const model = get("chat.model");
  if (model && isKnownModelId(model)) chat.model = model;
  const auto = get("chat.autoSelect");
  if (auto === "true" || auto === "false") chat.autoSelect = auto === "true";
  const tools = get("chat.disabledTools");
  if (tools) {
    try {
      const parsed: unknown = JSON.parse(tools);
      if (Array.isArray(parsed)) {
        chat.disabledTools = parsed.filter((name): name is string => typeof name === "string" && ALL_TOOL_NAMES.includes(name));
      }
    } catch {
      // Ignore a corrupt value.
    }
  }
  if (Object.keys(chat).length > 0) patch.chat = chat;
  return patch;
}

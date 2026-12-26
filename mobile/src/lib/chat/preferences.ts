import { knownModelId } from "@/lib/ai/model-catalog";
import { withFormerNames } from "@/lib/ai/tool-catalog";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/preferences";
import { usePreferences, useUpdatePreferences } from "~/lib/preferences";

// The web's chat settings (model, tools switched off, auto-select), synced.
export function useChatPreferences() {
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const saved = prefs.data?.chat ?? DEFAULT_PREFERENCES.chat;
  const chat = { ...saved, model: knownModelId(saved.model) };
  // Not before the saved settings arrive: a change built on the defaults would
  // overwrite them.
  const save = (patch: Partial<Preferences["chat"]>) => {
    if (prefs.data) update.mutate({ chat: patch });
  };
  const toggleTools = (names: string[], enabled: boolean) => {
    const off = new Set(chat.disabledTools);
    // Former names too, or a saved "off" would switch the tool off again.
    for (const name of names.flatMap(withFormerNames)) {
      if (enabled) off.delete(name);
      else off.add(name);
    }
    save({ disabledTools: [...off] });
  };
  return { chat, save, toggleTools, error: update.error };
}

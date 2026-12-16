import type { PreferencesPatch } from "@/lib/preferences";

// Lets the theme and font providers (which sit above the layouts, in the root
// layout) tell the PreferencesProvider (HT-FIX-05) that the user changed
// something, without importing each other. At most one listener: the
// PreferencesProvider of the current layout.
type Listener = (patch: PreferencesPatch) => void;

let listener: Listener | null = null;

export function onLocalPreferenceChange(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

export function notifyPreferenceChange(patch: PreferencesPatch): void {
  listener?.(patch);
}

import { PreferencesProvider } from "@/components/preferences-provider";
import { getUserPreferences } from "@/lib/preferences-data";

// Loads the signed-in user's saved preferences and provides them to the page
// (HT-FIX-05). Used by every workspace layout, so the settings are the same in
// the Task, Health and Finance trackers. Signed out: renders the children as is.
export async function PreferencesBoot({ children }: { children: React.ReactNode }) {
  const saved = await getUserPreferences();
  if (!saved) return children;
  return (
    <PreferencesProvider initial={saved.preferences} empty={saved.empty}>
      {children}
    </PreferencesProvider>
  );
}

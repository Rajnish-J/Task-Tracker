import * as Haptics from "expo-haptics";

// Haptics never block or fail an action: errors (no vibrator, emulator) are swallowed.
const safe = (fn: () => Promise<unknown>) => { void fn().catch(() => undefined); };

export const hapticSave = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const hapticDelete = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
export const hapticError = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
export const hapticSelect = () => safe(() => Haptics.selectionAsync());

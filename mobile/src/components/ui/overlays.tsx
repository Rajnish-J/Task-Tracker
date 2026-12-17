import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { Button } from "~/components/ui/form";
import { hapticDelete, hapticError } from "~/lib/ui/haptics";
import { createToastQueue, DEFAULT_TOAST_MS, runUndo, type Toast, type ToastInput } from "~/lib/ui/toast-store";
import { useTheme } from "~/theme/theme";

/** A bottom sheet for forms and pickers. Drag-free: tap the scrim or system back to close. */
export function BottomSheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const { colors, font } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ ...absoluteFill, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={{ backgroundColor: colors.popover, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: "85%", paddingTop: 8 }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
          {title ? <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 18, paddingHorizontal: 16, paddingTop: 12 }}>{title}</Text> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 24 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const absoluteFill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; destructive?: boolean };

type Ctx = { toast: (t: ToastInput) => void; confirm: (o: ConfirmOptions) => Promise<boolean> };
const OverlayContext = createContext<Ctx | null>(null);

export function useOverlays(): Ctx {
  const ctx = useContext(OverlayContext);
  if (!ctx) throw new Error("useOverlays must be used inside <OverlayProvider>");
  return ctx;
}

/** Hosts toasts and confirm dialogs for the whole app. */
export function OverlayProvider({ children }: { children: ReactNode }) {
  const { colors, font } = useTheme();
  const [current, setCurrent] = useState<Toast | null>(null);
  const queue = useMemo(() => createToastQueue(setCurrent), []);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!current) return;
    timer.current = setTimeout(() => queue.dismiss(current.id), current.durationMs ?? DEFAULT_TOAST_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [current, queue]);

  const value = useMemo<Ctx>(() => ({
    toast: (t) => { queue.show(t); },
    confirm: (o) => new Promise((resolve) => setDialog({ ...o, resolve })),
  }), [queue]);

  const answer = (v: boolean) => { if (v && dialog?.destructive) hapticDelete(); dialog?.resolve(v); setDialog(null); };

  return (
    <OverlayContext.Provider value={value}>
      {children}
      {current ? (
        <View pointerEvents="box-none" style={{ ...absoluteFill, justifyContent: "flex-end", padding: 16 }}>
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: current.tone === "error" ? colors.destructive : colors.foreground, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 }}
          >
            <Text style={{ flex: 1, color: colors.background, fontFamily: font.regular, fontSize: 15 }}>{current.message}</Text>
            {current.undo ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={12}
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={async () => {
                  const { undo, id } = current;
                  queue.dismiss(id);
                  const failed = await runUndo(undo!.run);
                  if (failed) { hapticError(); queue.show({ message: failed, tone: "error" }); }
                }}
              >
                <Text style={{ color: colors.background, fontFamily: font.bold, fontSize: 15, textDecorationLine: "underline" }}>{current.undo.label ?? "Undo"}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => answer(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 400, backgroundColor: colors.popover, borderRadius: 14, padding: 20, gap: 12 }}>
            <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 18 }}>{dialog?.title}</Text>
            {dialog?.message ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 15 }}>{dialog.message}</Text> : null}
            <View style={{ gap: 8, marginTop: 4 }}>
              <Button title={dialog?.confirmLabel ?? "Confirm"} variant={dialog?.destructive ? "destructive" : "primary"} onPress={() => answer(true)} />
              <Button title="Cancel" variant="outline" onPress={() => answer(false)} />
            </View>
          </View>
        </View>
      </Modal>
    </OverlayContext.Provider>
  );
}

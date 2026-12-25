import { useEffect, useReducer, useState } from "react";
import { Text, View } from "react-native";

import type { ApprovalView } from "@/lib/ai/chat-types";
import { approvalOutcome, isOpen } from "@/lib/ai/client/messages";
import { Button } from "~/components/ui/form";
import { useTheme } from "~/theme/theme";

export type Decide = (approval: ApprovalView, decision: "approve" | "cancel") => Promise<void>;

// A delete waiting for the user (CHAT-SAFE-03): what goes, and two buttons.
export function ApprovalCard({ approval, disabled, onDecide }: { approval: ApprovalView; disabled: boolean; onDecide: Decide }) {
  const { colors, font } = useTheme();
  const [busy, setBusy] = useState(false);
  // Turns the buttons off when the time runs out, without a reload.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const open = isOpen(approval);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(rerender, Math.max(0, Date.parse(approval.expiresAt) - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [open, approval.expiresAt]);

  const decide = async (decision: "approve" | "cancel") => {
    setBusy(true);
    await onDecide(approval, decision).finally(() => setBusy(false));
  };

  return (
    <View style={{ borderWidth: 1, borderColor: colors.destructive, borderRadius: 10, padding: 12, gap: 8 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{approval.title}?</Text>
      {approval.detail ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{approval.detail}</Text> : null}
      {open ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="Delete" variant="destructive" disabled={disabled || busy} onPress={() => void decide("approve")} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Cancel" variant="outline" disabled={disabled || busy} onPress={() => void decide("cancel")} />
          </View>
        </View>
      ) : (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 12 }}>
          {approvalOutcome(approval)}
        </Text>
      )}
    </View>
  );
}

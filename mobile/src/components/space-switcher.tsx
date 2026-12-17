import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import { useSpace } from "~/lib/space/space-context";
import { PERSONAL } from "~/lib/space/space";
import { Check, Users } from "~/theme/icons";
import { useTheme } from "~/theme/theme";

// Personal / team picker for the Task Tracker, like the web's space switcher.
export function SpaceSwitcher() {
  const { colors, font } = useTheme();
  const { teamId, name, teams, setTeamId } = useSpace();
  const [open, setOpen] = useState(false);
  const options = [{ id: null as string | null, name: PERSONAL }, ...teams.map((t) => ({ id: t.id as string | null, name: t.name }))];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Space: ${name}`}
        onPress={() => setOpen(true)}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginLeft: 12, marginTop: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}
      >
        <Users size={14} color={colors.mutedForeground} />
        <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 13 }}>{name}</Text>
      </Pressable>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setOpen(false)}>
          <View style={{ backgroundColor: colors.card, padding: 16, gap: 4, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.medium, marginBottom: 4 }}>Switch space</Text>
            {options.map((o) => (
              <Pressable
                key={o.id ?? "personal"}
                accessibilityRole="button"
                onPress={() => {
                  setTeamId(o.id);
                  setOpen(false);
                }}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 }}
              >
                <Text style={{ color: colors.foreground, fontFamily: font.regular, fontSize: 16 }}>{o.name}</Text>
                {o.id === teamId ? <Check size={18} color={colors.foreground} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

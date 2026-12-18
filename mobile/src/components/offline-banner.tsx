import { StyleSheet, Text, View } from "react-native";

import { useIsOnline } from "~/lib/data/online";

export function OfflineBanner() {
  if (useIsOnline()) return null;
  return (
    <View style={styles.bar} accessibilityRole="alert">
      <Text style={styles.text}>{"You're offline. Showing saved data; changes can't be saved."}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: "#92400e", paddingVertical: 6, paddingHorizontal: 12 },
  text: { color: "#fff", fontSize: 13, textAlign: "center" },
});

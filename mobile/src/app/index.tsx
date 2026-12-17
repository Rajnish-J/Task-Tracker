import Constants from "expo-constants";
import { Text, View } from "react-native";

export default function Home() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text>Task Tracker</Text>
      <Text>{String(Constants.expoConfig?.extra?.apiUrl)}</Text>
    </View>
  );
}

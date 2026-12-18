import type { ExpoConfig } from "expo/config";

import { version } from "./package.json";

// API base URL per environment (Android spec 7, AND-APP-01):
//   development -> the dev machine on the LAN (set API_URL, or it falls back to the emulator's host alias)
//   preview / production -> the Vercel deployment (set API_URL in the EAS profile)
const profile = process.env.APP_ENV ?? "development";
const apiUrl =
  process.env.API_URL ?? (profile === "development" ? "http://10.0.2.2:3000" : "https://task-tracker-gray-mu.vercel.app");

// Printed by `eas init`. It is not a secret: paste it here, so both this machine and
// the EAS build servers see it (EAS cannot write it into a .ts config itself).
const easProjectId = process.env.EAS_PROJECT_ID ?? "c1f93f11-6c39-47cb-8122-d11a9103a698";

const config: ExpoConfig = {
  name: "Task Tracker",
  slug: "task-tracker",
  // The one place to bump it is package.json (docs/release.md).
  version,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "tasktracker",
  userInterfaceStyle: "automatic",
  android: {
    package: "com.rajnishj.tasktracker",
    adaptiveIcon: {
      backgroundColor: "#171717",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-web-browser",
    "expo-sharing",
    ["expo-notifications", { icon: "./assets/images/android-icon-monochrome.png" }],
    "@react-native-community/datetimepicker",
    ["expo-splash-screen", { backgroundColor: "#171717", image: "./assets/images/splash-icon.png", imageWidth: 96 }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: { apiUrl, appEnv: profile, ...(easProjectId && { eas: { projectId: easProjectId } }) },
};

export default config;

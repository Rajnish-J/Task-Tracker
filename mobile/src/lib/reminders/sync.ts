import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";

import { finalize, type Reminder } from "./plan";
import { loadPlan } from "./sources";

export const CHANNELS = { tasks: "Tasks", payments: "Payments", water: "Water" } as const;
const ASKED_KEY = "tasktracker.reminders-asked";

// Bumped by cancelReminders, so a sync that started before sign-out schedules nothing.
let generation = 0;
// Syncs run one after another: two at once would cancel each other's work.
let queue: Promise<void> = Promise.resolve();

async function createChannels() {
  for (const [id, name] of Object.entries(CHANNELS)) {
    await Notifications.setNotificationChannelAsync(id, { name, importance: AndroidImportance.DEFAULT });
  }
}

// Android 13 and later asks; it needs a channel to exist first. Asked once on
// its own, after that only from Settings.
async function allowed(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || (await AsyncStorage.getItem(ASKED_KEY))) return false;
  await AsyncStorage.setItem(ASKED_KEY, "1");
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function run(started: number, now: Date) {
  const { quiet, sources } = await loadPlan();
  const results = await Promise.allSettled(sources.map((s) => s.load(now)));
  // A kind that failed to load keeps what it already has scheduled.
  const loaded = sources.filter((_, i) => results[i].status === "fulfilled").map((s) => s.kind);
  const wanted = finalize(results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), quiet, now);
  if (started !== generation || !loaded.length) return;

  await createChannels();
  if (wanted.length && !(await allowed())) return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (loaded.some((kind) => identifier.startsWith(`${kind}:`))) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  for (const reminder of wanted) {
    if (started !== generation) return;
    await schedule(reminder);
  }
}

const schedule = ({ id, kind, at, title, body, data }: Reminder) =>
  Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: kind },
  });

// Never rejects: offline or a server error leaves the schedule as it was.
export function syncReminders(now = () => new Date()): Promise<void> {
  const started = generation;
  queue = queue.then(() => (started === generation ? run(started, now()) : undefined)).catch(() => {});
  return queue;
}

async function clearAll() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

// Sign-out: nothing from this account may fire afterwards. Doesn't wait for a
// running sync (it may be stuck on the network); a second pass after it catches
// anything it was in the middle of scheduling.
export async function cancelReminders() {
  generation += 1;
  queue = queue.then(clearAll).catch(() => {});
  await clearAll().catch(() => {});
}

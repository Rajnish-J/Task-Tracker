import { formatMl } from "./water";

// The health module's standard mutation messages (spec 9 HT-ADD-05). Every
// add, edit and delete toasts exactly one of these titles; the description
// carries the detail (which foods, how much, the burn estimate).

export const HEALTH_FEEDBACK = {
  mealLogged: "Meal logged",
  mealUpdated: "Meal updated",
  mealAlreadySaved: "That meal was already saved",
  waterAdded: (amountMl: number) => `Water added (+${formatMl(amountMl)})`,
  waterUpdated: "Water updated",
  activityLogged: "Activity logged",
  activityUpdated: "Activity updated",
  weighInSaved: "Weigh-in saved",
  entryUpdated: "Entry updated",
  entryDeleted: "Entry deleted",
  entryRestored: "Entry restored",
} as const;

// A request that never reached the server (offline, a dropped connection):
// one message, offered with a Retry action where the request can be resent.
export function networkFailure(action: string): string {
  return `Couldn't ${action}. Check your connection and try again.`;
}

export function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

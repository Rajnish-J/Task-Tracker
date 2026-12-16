import {
  ACTIVITY_TYPE_LABELS,
  HEALTH_LIMITS,
  HEALTH_PROFILE_DEFAULTS,
  isActivityType,
  isStepActivityType,
  type ActivityType,
  type Intensity,
} from "./constants";
import { autoCaloriesBurned, wasEstimatedFromSteps } from "./calculations";
import { addDaysIso, eachDayIso } from "./dates";
import type { DailyTarget, DailyValue } from "./nutrition";

// Pure activity rules and summaries (spec 7). The mutations, the steps and
// workouts pages, the dashboard cards and the log dialog all go through these,
// so a total, a rule or a label is computed one way everywhere.

const ACTIVITY = HEALTH_LIMITS.activity;

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export type ActivityEntryRow = {
  id: string;
  logDate: string;
  type: ActivityType;
  steps: number | null;
  durationMin: number | null;
  distanceKm: number | null;
  intensity: Intensity;
  caloriesBurned: number | null;
  // true: the user typed caloriesBurned; false: it is the server's estimate.
  caloriesBurnedManual: boolean;
  notes: string | null;
  // ISO timestamps. `loggedAt` is when it was done, if recorded.
  loggedAt?: string | null;
  createdAt: string;
};

// A stored row as the pages and dialogs use it.
export function toActivityEntryRow(row: {
  id: string;
  logDate: string;
  type: string;
  steps: number | null;
  durationMin: number | null;
  distanceKm: number | null;
  intensity: string;
  caloriesBurned: number | null;
  caloriesBurnedManual: boolean;
  notes: string | null;
  loggedAt?: Date | null;
  createdAt: Date;
}): ActivityEntryRow {
  return {
    id: row.id,
    logDate: row.logDate,
    type: row.type as ActivityType,
    steps: row.steps,
    durationMin: row.durationMin,
    distanceKm: row.distanceKm,
    intensity: row.intensity as Intensity,
    caloriesBurned: row.caloriesBurned,
    caloriesBurnedManual: row.caloriesBurnedManual,
    notes: row.notes,
    loggedAt: row.loggedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Form fields per type (HT-ACT-01)
// ---------------------------------------------------------------------------

// Activities where a distance means nothing (a gym session, a yoga class).
const NO_DISTANCE_TYPES: readonly ActivityType[] = ["gym", "yoga"];

export type ActivityFieldSet = {
  // Steps field shown (walking, jogging, running).
  steps: boolean;
  distance: boolean;
  // A duration is required (every type that doesn't count steps).
  durationRequired: boolean;
};

export function activityFields(type: ActivityType): ActivityFieldSet {
  const counted = isStepActivityType(type);
  return {
    steps: counted,
    distance: !NO_DISTANCE_TYPES.includes(type),
    durationRequired: !counted,
  };
}

export type ActivityFieldKey = "steps" | "distanceKm";

const FIELD_LABELS: Record<ActivityFieldKey, string> = { steps: "steps", distanceKm: "distance" };

// Fields that hold a value now but that `next` doesn't use, so switching to it
// clears them.
export function incompatibleFields(
  values: { steps: string; distanceKm: string },
  next: ActivityType,
): ActivityFieldKey[] {
  const fields = activityFields(next);
  const out: ActivityFieldKey[] = [];
  if (!fields.steps && values.steps.trim() !== "") out.push("steps");
  if (!fields.distance && values.distanceKm.trim() !== "") out.push("distanceKm");
  return out;
}

export function describeFields(fields: readonly ActivityFieldKey[]): string {
  const labels = fields.map((field) => FIELD_LABELS[field]);
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

// Distance suggested from steps (0.0008 km a step), to two decimals.
export function suggestDistanceKm(steps: number): number {
  return Math.round(steps * ACTIVITY.kmPerStep * 100) / 100;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const intFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const kmFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatSteps(value: number): string {
  return `${intFormat.format(value)} step${value === 1 ? "" : "s"}`;
}

export function formatKm(value: number | null): string {
  return value === null ? "—" : `${kmFormat.format(value)} km`;
}

// "45 min", "1 h 30 min".
export function formatMinutes(value: number | null): string {
  if (value === null) return "—";
  const rounded = Math.round(value);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export function formatKcal(value: number | null): string {
  return value === null ? "—" : `${intFormat.format(value)} kcal`;
}

// One line describing an entry, for toasts and aria labels.
export function describeActivity(entry: {
  type: ActivityType;
  steps: number | null;
  durationMin: number | null;
}): string {
  const label = ACTIVITY_TYPE_LABELS[entry.type];
  if (entry.durationMin !== null) return `${formatMinutes(entry.durationMin)} of ${label.toLowerCase()}`;
  if (entry.steps !== null) return formatSteps(entry.steps);
  return label;
}

// Newest day first; within a day, the latest logged first.
export function compareActivityEntriesDesc(a: ActivityEntryRow, b: ActivityEntryRow): number {
  if (a.logDate !== b.logDate) return a.logDate < b.logDate ? 1 : -1;
  const aAt = a.loggedAt ?? a.createdAt;
  const bAt = b.loggedAt ?? b.createdAt;
  if (aAt !== bAt) return aAt < bAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Steps (HT-ACT-03)
// ---------------------------------------------------------------------------

// The daily step target: the profile's, or 8,000 without a profile.
export function stepTarget(profile: { stepTarget?: number | null } | null | undefined): DailyTarget {
  const value = profile?.stepTarget;
  if (typeof value === "number" && value > 0) return { value, kind: "target", source: "profile" };
  return { value: HEALTH_PROFILE_DEFAULTS.stepTarget, kind: "target", source: "default" };
}

// Days loaded before the range so the 7-day average and the streak can look
// back further than a short range.
export const STEP_HISTORY_DAYS = 30;

// The first day to load for a steps summary ending `to`.
export function stepHistoryFrom(from: string, to: string): string {
  const historyFrom = addDaysIso(to, -(STEP_HISTORY_DAYS - 1));
  return historyFrom < from ? historyFrom : from;
}

export type StepsSummary = {
  total: number;
  // Per day over the range.
  average: number;
  days: number;
  // Average of the last 7 days ending `to` (from the loaded history).
  average7: number;
  // One point per day from–to, 0 for a day without steps.
  series: DailyValue[];
  // The range's highest day (the latest of tied days), or null when no day
  // has steps.
  best: DailyValue | null;
  // Days in the range at or above the target, and that as a % of all days.
  daysMet: number;
  consistencyPct: number;
  // Consecutive days at or above the target, ending `to`. `to` itself counts
  // as in progress: when it isn't met yet, the streak ends the day before.
  streak: number;
  // True when the streak reaches back to the start of the loaded history, so
  // it may be longer ("30+ days").
  streakCapped: boolean;
  // Days above the suspicious-day line (e.g. 120,000 steps), newest first.
  suspicious: DailyValue[];
  // Entries with steps in the range, newest first.
  entries: ActivityEntryRow[];
};

// Everything the steps page and the dashboard Steps card show, from one set of
// rows. Several entries on one day are summed (morning + evening walks).
// `historyFrom` is the first day the rows were loaded from (see
// stepHistoryFrom); rows before `from` only feed the 7-day average and the
// streak.
export function summarizeSteps(
  rows: readonly ActivityEntryRow[],
  from: string,
  to: string,
  target: number,
  historyFrom: string = from,
): StepsSummary {
  const historyStart = historyFrom < from ? historyFrom : from;
  const stepRows = rows.filter((row) => row.steps !== null && row.logDate >= historyStart && row.logDate <= to);
  const byDate = new Map<string, number>();
  for (const row of stepRows) byDate.set(row.logDate, (byDate.get(row.logDate) ?? 0) + (row.steps ?? 0));

  const dates = eachDayIso(from, to);
  const series = dates.map((date) => ({ date, value: byDate.get(date) ?? 0 }));
  const total = series.reduce((sum, point) => sum + point.value, 0);

  const best = series.reduce<DailyValue | null>(
    (top, point) => (point.value > 0 && (top === null || point.value >= top.value) ? point : top),
    null,
  );
  const met = (value: number) => target > 0 && value >= target;
  const daysMet = series.filter((point) => met(point.value)).length;

  const last7 = eachDayIso(addDaysIso(to, -6), to);
  const average7 = last7.reduce((sum, date) => sum + (byDate.get(date) ?? 0), 0) / last7.length;

  let day = met(byDate.get(to) ?? 0) ? to : addDaysIso(to, -1);
  let streak = 0;
  while (day >= historyStart && met(byDate.get(day) ?? 0)) {
    streak += 1;
    day = addDaysIso(day, -1);
  }

  return {
    total,
    average: dates.length > 0 ? total / dates.length : 0,
    days: dates.length,
    average7,
    series,
    best,
    daysMet,
    consistencyPct: dates.length > 0 ? Math.round((daysMet / dates.length) * 100) : 0,
    streak,
    streakCapped: streak > 0 && day < historyStart,
    suspicious: [...series].reverse().filter((point) => point.value > ACTIVITY.suspiciousDailySteps),
    entries: stepRows.filter((row) => row.logDate >= from).sort(compareActivityEntriesDesc),
  };
}

// ---------------------------------------------------------------------------
// Workouts (HT-ACT-04)
// ---------------------------------------------------------------------------
//
// A workout is any entry with a duration. Steps-only entries (no duration)
// add no active minutes and are not workouts; they live on the steps page.

// `?type=`: one activity type, or null for "All". Anything else is "All".
export function parseActivityTypeFilter(raw: string | string[] | null | undefined): ActivityType | null {
  return isActivityType(raw) ? raw : null;
}

export type ActivityDayPoint = { date: string; burned: number; minutes: number };

export type ActivityTypeBreakdown = {
  type: ActivityType;
  count: number;
  minutes: number;
  burned: number;
};

export type ActivitySummary = {
  // The type filter applied to everything below except `breakdown`.
  type: ActivityType | null;
  workouts: number;
  activeMinutes: number;
  // Estimated kcal; entries without a burn add nothing.
  burned: number;
  days: number;
  // Active minutes in the 7 days ending `to` (from the loaded history),
  // against the weekly goal.
  weekMinutes: number;
  weeklyGoal: number;
  // One point per day from–to, zeros for days without workouts.
  series: ActivityDayPoint[];
  // Every type with a workout in the range (unfiltered), most minutes first.
  breakdown: ActivityTypeBreakdown[];
  // Workouts in the range, newest first.
  entries: ActivityEntryRow[];
};

export function isWorkout(row: { durationMin: number | null }): boolean {
  return row.durationMin !== null && row.durationMin > 0;
}

// Everything the workouts page and the dashboard Workouts card show, from one
// set of rows. Several workouts on one day are summed. Rows before `from`
// (see stepHistoryFrom) only feed the weekly minutes.
export function summarizeActivity(
  rows: readonly ActivityEntryRow[],
  from: string,
  to: string,
  type: ActivityType | null = null,
  weeklyGoal: number = ACTIVITY.weeklyActiveMinGoal,
): ActivitySummary {
  const workouts = rows.filter((row) => isWorkout(row) && row.logDate <= to);
  const matching = workouts.filter((row) => type === null || row.type === type);
  const inRange = matching.filter((row) => row.logDate >= from);

  const byDate = new Map<string, ActivityDayPoint>();
  for (const row of inRange) {
    const point = byDate.get(row.logDate) ?? { date: row.logDate, burned: 0, minutes: 0 };
    point.burned += row.caloriesBurned ?? 0;
    point.minutes += row.durationMin ?? 0;
    byDate.set(row.logDate, point);
  }
  const series = eachDayIso(from, to).map((date) => byDate.get(date) ?? { date, burned: 0, minutes: 0 });

  const weekFrom = addDaysIso(to, -6);
  const weekMinutes = matching
    .filter((row) => row.logDate >= weekFrom)
    .reduce((sum, row) => sum + (row.durationMin ?? 0), 0);

  const types = new Map<ActivityType, ActivityTypeBreakdown>();
  for (const row of workouts) {
    if (row.logDate < from) continue;
    const entry = types.get(row.type) ?? { type: row.type, count: 0, minutes: 0, burned: 0 };
    entry.count += 1;
    entry.minutes += row.durationMin ?? 0;
    entry.burned += row.caloriesBurned ?? 0;
    types.set(row.type, entry);
  }

  return {
    type,
    workouts: inRange.length,
    activeMinutes: series.reduce((sum, point) => sum + point.minutes, 0),
    burned: series.reduce((sum, point) => sum + point.burned, 0),
    days: series.length,
    weekMinutes,
    weeklyGoal,
    series,
    breakdown: [...types.values()].sort((a, b) => b.minutes - a.minutes || b.count - a.count),
    entries: [...inRange].sort(compareActivityEntriesDesc),
  };
}

// ---------------------------------------------------------------------------
// Consistency rules (HT-ACT-05)
// ---------------------------------------------------------------------------
//
// Rules that need several fields together. Errors block the save and attach
// to a field; warnings are returned with the saved entry and shown as a toast.
// Pure, so spec 10's business-rule layer (HT-VALID-02) can reuse them.

export type ActivityRuleIssue = { field: "distanceKm" | "steps"; message: string };

export type ActivityConsistency = {
  errors: ActivityRuleIssue[];
  warnings: string[];
};

const FOOT_TYPES: readonly ActivityType[] = ["walking", "jogging", "running"];

// The fastest believable average speed for a type, in km/h, or null when the
// type has no limit (swimming, gym, yoga, other).
export function maxSpeedKmh(type: ActivityType): number | null {
  if (FOOT_TYPES.includes(type)) return ACTIVITY.maxSpeedKmh.foot;
  if (type === "cycling") return ACTIVITY.maxSpeedKmh.cycling;
  return null;
}

const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function checkActivityConsistency(values: {
  type: ActivityType;
  steps: number | null;
  durationMin: number | null;
  distanceKm: number | null;
}): ActivityConsistency {
  const errors: ActivityRuleIssue[] = [];
  const warnings: string[] = [];
  const { type, steps, durationMin, distanceKm } = values;
  const timed = durationMin !== null && durationMin > 0;

  const limit = maxSpeedKmh(type);
  if (timed && limit !== null && distanceKm !== null && distanceKm > 0) {
    const speed = distanceKm / (durationMin / 60);
    if (speed > limit) {
      errors.push({
        field: "distanceKm",
        message: `${oneDecimal.format(distanceKm)} km in ${formatMinutes(durationMin)} is ${oneDecimal.format(speed)} km/h, faster than ${limit} km/h for ${ACTIVITY_TYPE_LABELS[type].toLowerCase()}. Check the distance or the duration.`,
      });
    }
  }

  if (timed && steps !== null && steps > 0) {
    const cadence = steps / durationMin;
    if (cadence > ACTIVITY.cadence.max) {
      errors.push({
        field: "steps",
        message: `That's ${Math.round(cadence)} steps a minute, more than the ${ACTIVITY.cadence.max} anyone can take. Check the steps or the duration.`,
      });
    } else if (cadence > ACTIVITY.cadence.warn) {
      warnings.push(`That's ${Math.round(cadence)} steps a minute, which is unusually fast. Double-check the steps and the duration.`);
    }
  }

  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// Daily merge (HT-ACT-06)
// ---------------------------------------------------------------------------

// A steps-only walk: a step type with steps. It may also carry a duration and
// a distance (a timed walk), which the merge sums. Anything else is a workout
// and is never merged.
export function isMergeableStepEntry(row: { type: ActivityType; steps: number | null }): boolean {
  return isStepActivityType(row.type) && row.steps !== null;
}

// The step entries of `date` that "Merge" would combine, oldest first.
export function mergeableStepEntries(rows: readonly ActivityEntryRow[], date: string): ActivityEntryRow[] {
  return rows
    .filter((row) => row.logDate === date && isMergeableStepEntry(row))
    .sort((a, b) => -compareActivityEntriesDesc(a, b));
}

type MergeSource = Pick<
  ActivityEntryRow,
  "id" | "logDate" | "type" | "steps" | "durationMin" | "distanceKm" | "intensity" | "caloriesBurned" | "caloriesBurnedManual" | "notes"
>;

export type MergedStepEntry = {
  logDate: string;
  type: ActivityType;
  steps: number;
  durationMin: number | null;
  distanceKm: number | null;
  intensity: Intensity;
  caloriesBurned: number | null;
  caloriesBurnedManual: boolean;
  notes: string | null;
};

export type StepMergePlan = { ok: true; merged: MergedStepEntry } | { ok: false; message: string };

function sumOrNull(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length === 0 ? null : present.reduce((sum, value) => sum + value, 0);
}

function sameValue<T>(values: readonly T[]): T | undefined {
  return values.every((value) => value === values[0]) ? values[0] : undefined;
}

// One row from a day's step entries: steps, duration and distance summed. The
// burn is recomputed from the merged values, except when every row has the
// same manual value, which is kept. Mixed types merge as walking, mixed
// intensities as moderate. Refused for fewer than two rows, a workout, a
// future date, or a result outside the entry bounds or rules.
export function planStepMerge(
  rows: readonly MergeSource[],
  { today, weightKg }: { today: string; weightKg: number },
): StepMergePlan {
  if (rows.length < 2) return { ok: false, message: "There's nothing to merge: it takes two or more step entries." };
  const date = rows[0].logDate;
  if (rows.some((row) => row.logDate !== date)) return { ok: false, message: "Only entries from the same day can be merged." };
  if (date > today) return { ok: false, message: "Entries on future dates can't be merged." };
  if (!rows.every(isMergeableStepEntry)) {
    return { ok: false, message: "Workouts can't be merged. Only steps entries (walking, jogging, running) can." };
  }

  const steps = rows.reduce((sum, row) => sum + (row.steps ?? 0), 0);
  const durationMin = sumOrNull(rows.map((row) => row.durationMin));
  const rawDistance = sumOrNull(rows.map((row) => row.distanceKm));
  const distanceKm = rawDistance === null ? null : Math.round(rawDistance * 100) / 100;
  if (steps > ACTIVITY.steps.max) {
    return { ok: false, message: `Together these come to more than ${ACTIVITY.steps.max.toLocaleString("en-US")} steps, the most one entry can hold.` };
  }
  if (durationMin !== null && durationMin > ACTIVITY.durationMin.max) {
    return { ok: false, message: "Together these come to more than 24 hours." };
  }
  if (distanceKm !== null && distanceKm > ACTIVITY.distanceKm.max) {
    return { ok: false, message: `Together these come to more than ${ACTIVITY.distanceKm.max} km.` };
  }

  const type = sameValue(rows.map((row) => row.type)) ?? "walking";
  const intensity = sameValue(rows.map((row) => row.intensity)) ?? "moderate";
  const { errors } = checkActivityConsistency({ type, steps, durationMin, distanceKm });
  if (errors.length > 0) {
    // Usually: untimed steps added to a short timed walk inflate the cadence.
    const someUntimed = durationMin !== null && rows.some((row) => row.durationMin === null);
    return {
      ok: false,
      message: someUntimed
        ? `Only some of these entries have a duration, so the merged entry would count ${Math.round(steps / durationMin)} steps a minute. Add a duration to each entry first, or leave them separate.`
        : `The merged entry wouldn't be valid: ${errors[0].message}`,
    };
  }

  const manual = rows.every((row) => row.caloriesBurnedManual) ? sameValue(rows.map((row) => row.caloriesBurned)) : undefined;
  const caloriesBurned =
    manual !== undefined && manual !== null
      ? manual
      : autoCaloriesBurned(
          { type, intensity, steps, durationMin, estimateFromSteps: rows.some(wasEstimatedFromSteps) },
          weightKg,
        );

  const joinedNotes = rows
    .map((row) => row.notes?.trim())
    .filter((note): note is string => Boolean(note))
    .join("; ");

  return {
    ok: true,
    merged: {
      logDate: date,
      type,
      steps,
      durationMin,
      distanceKm,
      intensity,
      caloriesBurned,
      caloriesBurnedManual: manual !== undefined && manual !== null,
      notes: joinedNotes ? joinedNotes.slice(0, ACTIVITY.notesMaxLength) : null,
    },
  };
}

import {
  ACTIVITY_TYPE_LABELS,
  HEALTH_LIMITS,
  isStepActivityType,
  type ActivityType,
  type Intensity,
} from "./constants";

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
  // ISO timestamp.
  createdAt: string;
};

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

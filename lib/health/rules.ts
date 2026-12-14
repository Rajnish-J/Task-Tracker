import { checkActivityConsistency } from "./activity";
import { calorieFloor, entryUnitIssue, type ScalableFood } from "./calculations";
import { HEALTH_LIMITS, type ActivityType, type FoodEntryUnit, type Sex } from "./constants";
import { addYearsIso, isIsoDate } from "./dates";
import { fieldError, HealthValidationError, type FieldErrors } from "./errors";
import { nutrientSanityIssue, type EntrySnapshot } from "./nutrition";
import { dailyCapCheck } from "./water";

// Business rules that a Zod schema can't express on its own (spec 10
// HT-VALID-02): they need the database, the user's "today", the catalog row
// or several values together. Each one is a plain function that throws a
// HealthValidationError, so the mutations call them before any write and the
// unit tests call them directly. The mutations do the reads (a food row, a
// day's total) and pass the values in; nothing here touches the database.
//
// Schema-local cross-field rules (sugar ≤ carbs on a custom food, steps or a
// duration on an activity) stay in validation.ts as superRefine. Thresholds
// live in HEALTH_LIMITS so tests, rules and UI copy agree.

// Shown when a food row points at a food that is gone or not the user's.
export const REMOVED_FOOD_MESSAGE = "One of these foods was removed from the catalog. Remove it and pick another.";

type RuleContext = {
  // The form field the message belongs under.
  field?: string;
  // Prefixed to the message, e.g. the food's name in a multi-row meal.
  label?: string;
};

function withLabel(message: string, label?: string): string {
  return label ? `${label}: ${message}` : message;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

// Why a log date can't be used, or null. `latest` is today in the user's
// timezone. Future dates would count towards days that haven't happened, and
// dates more than 5 years back are almost always a typo in the year.
export function logDateIssue(value: string, latest: string): string | null {
  if (!isIsoDate(value)) return "Choose a valid date.";
  if (value > latest) return "The date can't be in the future.";
  const years = HEALTH_LIMITS.logDateMaxYearsBack;
  if (value < addYearsIso(latest, -years)) return `The date can't be more than ${years} years ago.`;
  return null;
}

export function assertNotFutureDate(date: string, latest: string, { field = "logDate" }: RuleContext = {}): void {
  const issue = logDateIssue(date, latest);
  if (issue) throw fieldError("invalid", field, issue);
}

// ---------------------------------------------------------------------------
// Foods and entries
// ---------------------------------------------------------------------------

// A user may log global foods and their own custom foods, never another
// user's. A food the user can't see is reported exactly like a deleted one,
// so the error never confirms that someone else's food exists.
export function assertFoodVisible<T extends { ownerUserId: string | null }>(
  food: T | null | undefined,
  userId: string,
  { field = "entries", label }: RuleContext = {},
): asserts food is T {
  if (!food || (food.ownerUserId !== null && food.ownerUserId !== userId)) {
    throw fieldError("not_found", field, withLabel(REMOVED_FOOD_MESSAGE, label));
  }
}

// g foods are logged in g and ml foods in ml (there's no density data to
// convert between them); piece needs the food's serving size.
export function assertUnitCompatible(
  food: Pick<ScalableFood, "baseUnit" | "servingSizeG">,
  unit: FoodEntryUnit,
  { field = "entries", label }: RuleContext = {},
): void {
  const issue = entryUnitIssue(food, unit);
  if (issue) throw fieldError("invalid", field, withLabel(issue.message, label));
}

// One entry is 0.1–5,000 g or ml once pieces are converted: below that it
// rounds to nothing, above it is a typo (5 kg of one food in one sitting).
// Returns the quantity in the food's base unit.
export function assertEntryQuantity(
  quantity: number,
  unit: FoodEntryUnit,
  food: Pick<ScalableFood, "baseUnit" | "servingSizeG">,
  { field = "entries", label }: RuleContext = {},
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw fieldError("invalid", field, withLabel("Enter a quantity above 0.", label));
  }
  assertUnitCompatible(food, unit, { field, label });
  const quantityInBase = unit === "piece" ? quantity * (food.servingSizeG as number) : quantity;
  const { min, max } = HEALTH_LIMITS.food.quantity;
  if (quantityInBase < min || quantityInBase > max) {
    const message =
      quantityInBase > max
        ? `A single entry can be at most ${max.toLocaleString("en-US")} ${food.baseUnit}.`
        : `A single entry must be at least ${min} ${food.baseUnit}.`;
    throw fieldError("invalid", field, withLabel(message, label));
  }
  return quantityInBase;
}

// A scaled entry must be physically possible before it's stored: see
// nutrientSanityIssue (no negatives, ≤ 20,000 kcal, no macro heavier than the
// food). Sugar and fat parts are clamped, not rejected, by computeEntrySnapshot.
export function assertNutrientSanity(snapshot: EntrySnapshot, { field = "entries", label }: RuleContext = {}): void {
  const issue = nutrientSanityIssue(snapshot);
  if (issue) throw fieldError("invalid", field, withLabel(issue, label));
}

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------

// Drinking more than 15 L in a day is dangerous (hyponatraemia), so a write
// that would take a day past it is refused; above 10 L it is saved with a
// warning. `currentTotalMl` is the day's total without this drink, read by the
// mutation under the user's water lock, so two tabs can't both slip under the
// cap. Returns the new total and whether to warn.
export function assertWaterDailyCap(
  currentTotalMl: number,
  amountMl: number,
  { field = "amountMl" }: RuleContext = {},
): { totalMl: number; warning: boolean } {
  const cap = dailyCapCheck(currentTotalMl, amountMl);
  if (!cap.ok) throw fieldError("limit", field, cap.message);
  return { totalMl: cap.totalMl, warning: cap.warning };
}

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

// Implied speed (≤ 40 km/h on foot, ≤ 80 km/h cycling) and cadence
// (≤ 300 steps a minute) catch a mistyped distance, duration or step count.
// Throws with every failing field; returns the warnings that don't block a
// save (an unusually fast but possible cadence).
export function assertActivityConsistency(input: {
  type: ActivityType;
  steps: number | null;
  durationMin: number | null;
  distanceKm: number | null;
}): string[] {
  const { errors, warnings } = checkActivityConsistency(input);
  if (errors.length > 0) {
    const fieldErrors: FieldErrors = {};
    for (const issue of errors) fieldErrors[issue.field] ??= issue.message;
    throw new HealthValidationError("invalid", errors[0].message, fieldErrors);
  }
  return warnings;
}

// ---------------------------------------------------------------------------
// Profile and targets
// ---------------------------------------------------------------------------

// Eating below 1,200 kcal (1,500 for men) without supervision risks muscle
// loss and deficiencies, so no target, typed or calculated, goes below the
// floor. The hard ceiling is 10,000 kcal (HEALTH_LIMITS.maxTargets): spec 3
// lets a calculated target above 6,000 kcal through with a warning
// (calorieDisplayCap) for very large or very active people, so 6,000 can't be
// a hard limit here.
export function assertSafeCalorieTarget(sex: Sex, calorieTarget: number, { field = "calorieTarget" }: RuleContext = {}): void {
  const floor = calorieFloor(sex);
  if (calorieTarget < floor) {
    throw fieldError("limit", field, `For safety the calorie target can't be below ${floor.toLocaleString("en-US")} kcal.`);
  }
  const max = HEALTH_LIMITS.maxTargets.calorieTarget;
  if (calorieTarget > max) {
    throw fieldError("limit", field, `The calorie target can't be more than ${max.toLocaleString("en-US")} kcal.`);
  }
}

// Targets are calculated from age, sex, height and weight, so all four must be
// known. Onboarding always sets them; this guards rows edited by hand or
// created before onboarding saved a weigh-in.
export function assertProfileComplete<
  T extends { dateOfBirth: string | null; heightCm: number | null; currentWeightKg: number | null },
>(profile: T | null | undefined): asserts profile is T & { dateOfBirth: string; heightCm: number; currentWeightKg: number } {
  if (!profile) throw new HealthValidationError("not_found", "Set up your health profile first.");
  const missing: FieldErrors = {};
  if (!profile.dateOfBirth) missing.dateOfBirth = "Add your date of birth.";
  if (!profile.heightCm) missing.heightCm = "Add your height.";
  if (!profile.currentWeightKg) missing.currentWeightKg = "Log your weight.";
  if (Object.keys(missing).length > 0) {
    throw new HealthValidationError("invalid", "Complete your profile in Health settings first.", missing);
  }
}

// Health personal data is stored encrypted beside the plaintext column
// (AND-SEC-05): every write fills both, every read prefers the ciphertext.
// `seal*` returns only the Enc columns for the keys present in the input, so a
// partial update never blanks a column it didn't touch.
import type { FieldCipher } from "@/lib/security/cipher";

export const PROFILE = "HealthProfile";
export const METRIC = "BodyMetric";
export const MEAL = "MealLog";
export const ACTIVITY = "ActivityLog";

type ProfileFields = {
  dateOfBirth?: string | null;
  heightCm?: number;
  currentWeightKg?: number | null;
  targetWeightKg?: number | null;
};

export function sealProfile(c: FieldCipher, v: ProfileFields) {
  const out: {
    dateOfBirthEnc?: string | null;
    heightCmEnc?: string | null;
    currentWeightKgEnc?: string | null;
    targetWeightKgEnc?: string | null;
  } = {};
  if ("dateOfBirth" in v) out.dateOfBirthEnc = c.text(PROFILE, "dateOfBirth", v.dateOfBirth);
  if ("heightCm" in v) out.heightCmEnc = c.number(PROFILE, "heightCm", v.heightCm);
  if ("currentWeightKg" in v) out.currentWeightKgEnc = c.number(PROFILE, "currentWeightKg", v.currentWeightKg);
  if ("targetWeightKg" in v) out.targetWeightKgEnc = c.number(PROFILE, "targetWeightKg", v.targetWeightKg);
  return out;
}

export function openProfile<
  T extends {
    dateOfBirth: string | null;
    dateOfBirthEnc: string | null;
    heightCm: number;
    heightCmEnc: string | null;
    currentWeightKg: number | null;
    currentWeightKgEnc: string | null;
    targetWeightKg: number | null;
    targetWeightKgEnc: string | null;
  },
>(c: FieldCipher, row: T): T {
  return {
    ...row,
    dateOfBirth: c.openText(PROFILE, "dateOfBirth", row.dateOfBirthEnc, row.dateOfBirth),
    heightCm: c.openNumber(PROFILE, "heightCm", row.heightCmEnc, row.heightCm) ?? row.heightCm,
    currentWeightKg: c.openNumber(PROFILE, "currentWeightKg", row.currentWeightKgEnc, row.currentWeightKg),
    targetWeightKg: c.openNumber(PROFILE, "targetWeightKg", row.targetWeightKgEnc, row.targetWeightKg),
  };
}

type MetricFields = {
  weightKg?: number;
  bodyFatPct?: number | null;
  waistCm?: number | null;
  chestCm?: number | null;
  hipCm?: number | null;
  notes?: string | null;
};

export function sealMetric(c: FieldCipher, v: MetricFields) {
  const out: {
    weightKgEnc?: string | null;
    bodyFatPctEnc?: string | null;
    waistCmEnc?: string | null;
    chestCmEnc?: string | null;
    hipCmEnc?: string | null;
    notesEnc?: string | null;
  } = {};
  if ("weightKg" in v) out.weightKgEnc = c.number(METRIC, "weightKg", v.weightKg);
  if ("bodyFatPct" in v) out.bodyFatPctEnc = c.number(METRIC, "bodyFatPct", v.bodyFatPct);
  if ("waistCm" in v) out.waistCmEnc = c.number(METRIC, "waistCm", v.waistCm);
  if ("chestCm" in v) out.chestCmEnc = c.number(METRIC, "chestCm", v.chestCm);
  if ("hipCm" in v) out.hipCmEnc = c.number(METRIC, "hipCm", v.hipCm);
  if ("notes" in v) out.notesEnc = c.text(METRIC, "notes", v.notes);
  return out;
}

export function openMetric<
  T extends {
    weightKg: number;
    weightKgEnc: string | null;
    bodyFatPct: number | null;
    bodyFatPctEnc: string | null;
    waistCm: number | null;
    waistCmEnc: string | null;
    chestCm: number | null;
    chestCmEnc: string | null;
    hipCm: number | null;
    hipCmEnc: string | null;
    notes: string | null;
    notesEnc: string | null;
  },
>(c: FieldCipher, row: T): T {
  return {
    ...row,
    weightKg: c.openNumber(METRIC, "weightKg", row.weightKgEnc, row.weightKg) ?? row.weightKg,
    bodyFatPct: c.openNumber(METRIC, "bodyFatPct", row.bodyFatPctEnc, row.bodyFatPct),
    waistCm: c.openNumber(METRIC, "waistCm", row.waistCmEnc, row.waistCm),
    chestCm: c.openNumber(METRIC, "chestCm", row.chestCmEnc, row.chestCm),
    hipCm: c.openNumber(METRIC, "hipCm", row.hipCmEnc, row.hipCm),
    notes: c.openText(METRIC, "notes", row.notesEnc, row.notes),
  };
}

/** Meal and activity notes. `table` is MEAL or ACTIVITY. */
export const sealNotes = (c: FieldCipher, table: string, notes: string | null | undefined) =>
  c.text(table, "notes", notes);

export function openNotes<T extends { notes: string | null; notesEnc: string | null }>(
  c: FieldCipher,
  table: string,
  row: T,
): T {
  return { ...row, notes: c.openText(table, "notes", row.notesEnc, row.notes) };
}

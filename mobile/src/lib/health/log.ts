// Request bodies for steps, workouts and weigh-ins. Blank optional fields are left out so the
// server's own schema (the one the web uses) decides what is valid.
const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

export const stepsPayload = (p: { logDate: string; time: string; steps: string }) => ({
  logDate: p.logDate, time: p.time || undefined, type: "walking", steps: num(p.steps),
});

export const workoutPayload = (p: {
  logDate: string; time: string; type: string; durationMin: string; distanceKm: string; intensity: string; caloriesBurned: string; notes: string;
}) => ({
  logDate: p.logDate, time: p.time || undefined, type: p.type, durationMin: num(p.durationMin), distanceKm: num(p.distanceKm),
  intensity: p.intensity, caloriesBurned: num(p.caloriesBurned), notes: p.notes.trim() || undefined,
});

export const weightPayload = (p: {
  logDate: string; time: string; weightKg: string; bodyFatPct: string; waistCm: string; chestCm: string; hipCm: string; notes: string;
}) => ({
  logDate: p.logDate, time: p.time || undefined, weightKg: num(p.weightKg), bodyFatPct: num(p.bodyFatPct), waistCm: num(p.waistCm),
  chestCm: num(p.chestCm), hipCm: num(p.hipCm), notes: p.notes.trim() || undefined,
});

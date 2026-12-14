import { HEALTH_LIMITS, HEALTH_PROFILE_DEFAULTS } from "./constants";
import { eachDayIso } from "./dates";
import type { DailyTarget, DailyValue } from "./nutrition";

// Pure hydration rules and summaries (spec 6). The mutations, the water page
// and the dashboard card all go through these, so a total, a cap or a
// percentage is computed one way everywhere.

const WATER = HEALTH_LIMITS.water;

// ---------------------------------------------------------------------------
// Daily cap (HT-WATER-01 / HT-WATER-04)
// ---------------------------------------------------------------------------

export const WATER_DAILY_CAP_MESSAGE = "That would exceed the daily safe limit";

export type DailyCapResult =
  | { ok: true; totalMl: number; warning: boolean }
  | { ok: false; totalMl: number; message: string };

// Whether a day that already has `currentTotalMl` can take `amountMl` more.
// Above 10,000 ml it is allowed with a warning; above 15,000 ml it is
// rejected. Server-side only: the client never decides this.
export function dailyCapCheck(currentTotalMl: number, amountMl: number): DailyCapResult {
  const totalMl = currentTotalMl + amountMl;
  if (totalMl > WATER.dailyMaxMl) return { ok: false, totalMl, message: WATER_DAILY_CAP_MESSAGE };
  return { ok: true, totalMl, warning: totalMl > WATER.dailyWarnMl };
}

// ---------------------------------------------------------------------------
// Idempotency (HT-WATER-04)
// ---------------------------------------------------------------------------

// A second add of the same amount for the same day, `windowMs` or less after
// the first, is the same tap arriving twice (a double click, a retried
// request), not a second drink. Both times come from the database clock.
export function isDuplicateWaterAdd(previousCreatedAt: Date, now: Date, windowMs: number = WATER.duplicateWindowMs): boolean {
  const age = now.getTime() - previousCreatedAt.getTime();
  return age >= 0 && age <= windowMs;
}

// ---------------------------------------------------------------------------
// Target
// ---------------------------------------------------------------------------

// The daily water target: the profile's, or the 3,000 ml default (labelled
// "default goal") when there is no profile yet.
export function waterTarget(profile: { waterTargetMl?: number | null } | null | undefined): DailyTarget {
  const value = profile?.waterTargetMl;
  if (typeof value === "number" && value > 0) return { value, kind: "target", source: "profile" };
  return { value: HEALTH_PROFILE_DEFAULTS.waterTargetMl, kind: "target", source: "default" };
}

// Share of the target, uncapped (1.12 = 112%). The ring caps itself.
export function waterRatio(valueMl: number, targetMl: number): number {
  return targetMl > 0 ? valueMl / targetMl : 0;
}

// ---------------------------------------------------------------------------
// Summary (HT-WATER-03)
// ---------------------------------------------------------------------------

export type WaterEntryRow = {
  id: string;
  logDate: string;
  amountMl: number;
  // ISO timestamps.
  loggedAt: string;
  createdAt: string;
};

export type WaterDayGroup = {
  date: string;
  totalMl: number;
  // Oldest first, by loggedAt then id.
  entries: WaterEntryRow[];
};

export type WaterHistoryRow = {
  date: string;
  totalMl: number;
  entryCount: number;
  // Uncapped share of the target, as a percentage.
  pct: number;
  goalMet: boolean;
};

export type WaterSummary = {
  totalMl: number;
  averageMl: number;
  days: number;
  daysLogged: number;
  // One point per day from–to, 0 for a day with no drinks.
  series: DailyValue[];
  // Days that have drinks, newest first.
  groups: WaterDayGroup[];
  // Every day in the range, newest first.
  history: WaterHistoryRow[];
};

export function compareWaterEntries(a: WaterEntryRow, b: WaterEntryRow): number {
  if (a.loggedAt !== b.loggedAt) return a.loggedAt < b.loggedAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Totals, the zero-filled daily series, the per-day log and the history table,
// all from one set of rows. Rows outside from–to are ignored. Days are the
// row's calendar logDate, never its timestamp.
export function summarizeWater(rows: readonly WaterEntryRow[], from: string, to: string, targetMl: number): WaterSummary {
  const byDate = new Map<string, WaterEntryRow[]>();
  for (const row of rows) {
    if (row.logDate < from || row.logDate > to) continue;
    const list = byDate.get(row.logDate);
    if (list) list.push(row);
    else byDate.set(row.logDate, [row]);
  }

  const dates = eachDayIso(from, to);
  const series = dates.map((date) => ({
    date,
    value: (byDate.get(date) ?? []).reduce((sum, row) => sum + row.amountMl, 0),
  }));
  const totalMl = series.reduce((sum, point) => sum + point.value, 0);

  const groups = [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, entries]) => ({
      date,
      totalMl: entries.reduce((sum, row) => sum + row.amountMl, 0),
      entries: [...entries].sort(compareWaterEntries),
    }));

  const history = [...series].reverse().map((point) => {
    const ratio = waterRatio(point.value, targetMl);
    return {
      date: point.date,
      totalMl: point.value,
      entryCount: byDate.get(point.date)?.length ?? 0,
      pct: Math.round(ratio * 100),
      goalMet: targetMl > 0 && point.value >= targetMl,
    };
  });

  return {
    totalMl,
    averageMl: dates.length > 0 ? totalMl / dates.length : 0,
    days: dates.length,
    daysLogged: byDate.size,
    series,
    groups,
    history,
  };
}

// "1,250 ml" / "1.25 L" for amounts of a litre or more when `litres`.
export function formatMl(value: number, { litres = false }: { litres?: boolean } = {}): string {
  if (litres && Math.abs(value) >= 1000) {
    return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value / 1000)} L`;
  }
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)} ml`;
}

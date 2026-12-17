import { HEALTH_RANGE_LABELS, type HealthRange } from "@/lib/health/constants";
import { parseHealthDate, parseHealthRange, resolveHealthRange, type ResolvedHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";

type RawParam = string | string[] | undefined;

export type HealthView = {
  range: HealthRange;
  today: string;
  // The last day the range covers (`?date=`, default today).
  anchor: string;
  from: string;
  to: string;
  days: number;
  // "7 days" when anchored on today, "7 days to Dec 1" otherwise.
  rangeLabel: string;
  resolved: ResolvedHealthRange;
};

// The window a health page shows, from `?range=` and `?date=` (spec 11
// HT-FIX-02). Server only: "today" comes from the timezone cookie.
export async function getHealthView(params: { range?: RawParam; date?: RawParam }): Promise<HealthView> {
  return resolveHealthView(params, await getHealthToday());
}

// The same window for a caller that already knows "today" (the mobile API gets
// it from the X-Timezone header instead of the web's cookie).
export function resolveHealthView(params: { range?: RawParam; date?: RawParam }, today: string): HealthView {
  const { range } = parseHealthRange(params.range);
  const { date: anchor } = parseHealthDate(params.date, today);
  const resolved = resolveHealthRange(range, today, anchor);
  return {
    range,
    today,
    anchor,
    from: resolved.from,
    to: resolved.to,
    days: resolved.days,
    rangeLabel: anchor === today ? HEALTH_RANGE_LABELS[range] : resolved.label,
    resolved,
  };
}

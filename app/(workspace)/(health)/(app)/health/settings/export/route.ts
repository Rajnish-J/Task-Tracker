import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  activityLogs,
  bodyMetrics,
  foodEntries,
  foodImportBatches,
  foodItems,
  healthProfiles,
  mealLogs,
  waterLogs,
} from "@/lib/db/schema";
import { getHealthApiUserId } from "@/lib/health/session";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

// Downloads the signed-in user's health data (spec 3 HT-METRIC-05).
//   ?format=json  every health table, owner-scoped (default)
//   ?format=csv   weigh-in history
// Only the caller's own rows are read; global catalog foods are not included.
export async function GET(request: Request) {
  // 401 rather than a redirect: this is a download, not a page.
  const userId = await getHealthApiUserId();
  if (!userId) {
    return Response.json({ error: "Sign in to export your data." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const today = await getHealthToday();

  if (format === "csv") {
    const rows = await db
      .select()
      .from(bodyMetrics)
      .where(eq(bodyMetrics.userId, userId))
      .orderBy(asc(bodyMetrics.logDate));
    const header = ["date", "weight_kg", "body_fat_pct", "waist_cm", "chest_cm", "hip_cm", "notes"];
    const lines = rows.map((row) =>
      [row.logDate, row.weightKg, row.bodyFatPct, row.waistCm, row.chestCm, row.hipCm, row.notes].map(csvCell).join(","),
    );
    return download([header.join(","), ...lines].join("\r\n") + "\r\n", `weigh-ins-${today}.csv`, "text/csv; charset=utf-8");
  }

  const [profile, metrics, meals, entries, water, activity, customFoods, imports] = await Promise.all([
    db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId)),
    db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, userId)).orderBy(asc(bodyMetrics.logDate)),
    db.select().from(mealLogs).where(eq(mealLogs.userId, userId)).orderBy(asc(mealLogs.logDate)),
    db.select().from(foodEntries).where(eq(foodEntries.userId, userId)).orderBy(asc(foodEntries.createdAt)),
    db.select().from(waterLogs).where(eq(waterLogs.userId, userId)).orderBy(asc(waterLogs.logDate)),
    db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).orderBy(asc(activityLogs.logDate)),
    db.select().from(foodItems).where(eq(foodItems.ownerUserId, userId)),
    db.select().from(foodImportBatches).where(eq(foodImportBatches.userId, userId)),
  ]);

  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      profile: profile[0] ?? null,
      bodyMetrics: metrics,
      mealLogs: meals,
      foodEntries: entries,
      waterLogs: water,
      activityLogs: activity,
      customFoods,
      foodImportBatches: imports,
    },
    null,
    2,
  );
  return download(body, `health-data-${today}.json`, "application/json; charset=utf-8");
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  // Quote anything with a delimiter, quote or newline; neutralise leading
  // formula characters so spreadsheets don't execute notes.
  const safe = /^[=+\-@\t\r]/.test(text) && typeof value === "string" ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function download(body: string, fileName: string, contentType: string) {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

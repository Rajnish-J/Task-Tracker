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
import { ACTIVITY, MEAL, openMetric, openNotes, openProfile } from "@/lib/health/sealing";
import { userCipher } from "@/lib/security/cipher";

// The health data download, shared by the web's export route and the mobile
// API. Only the user's own rows are read; global catalog foods are not included.
//   json  every health table, owner-scoped
//   csv   weigh-in history
export type HealthExportFormat = "json" | "csv";
export type HealthExportFile = { body: string; fileName: string; contentType: string };

export async function buildHealthExport(userId: string, format: HealthExportFormat, today: string): Promise<HealthExportFile> {
  if (format === "csv") {
    const cipher = await userCipher(userId);
    const rows = (
      await db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, userId)).orderBy(asc(bodyMetrics.logDate))
    ).map((row) => openMetric(cipher, row));
    const header = ["date", "weight_kg", "body_fat_pct", "waist_cm", "chest_cm", "hip_cm", "notes"];
    const lines = rows.map((row) =>
      [row.logDate, row.weightKg, row.bodyFatPct, row.waistCm, row.chestCm, row.hipCm, row.notes].map(csvCell).join(","),
    );
    return { body: [header.join(","), ...lines].join("\r\n") + "\r\n", fileName: `weigh-ins-${today}.csv`, contentType: "text/csv; charset=utf-8" };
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

  // Decrypted for the owner; the ciphertext columns are left out of the file.
  const cipher = await userCipher(userId);
  const plain = <T extends object>(row: T) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => !key.endsWith("Enc")));
  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      profile: profile[0] ? plain(openProfile(cipher, profile[0])) : null,
      bodyMetrics: metrics.map((row) => plain(openMetric(cipher, row))),
      mealLogs: meals.map((row) => plain(openNotes(cipher, MEAL, row))),
      foodEntries: entries,
      waterLogs: water,
      activityLogs: activity.map((row) => plain(openNotes(cipher, ACTIVITY, row))),
      customFoods,
      foodImportBatches: imports,
    },
    null,
    2,
  );
  return { body, fileName: `health-data-${today}.json`, contentType: "application/json; charset=utf-8" };
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  // Quote anything with a delimiter, quote or newline; neutralise leading
  // formula characters so spreadsheets don't execute notes.
  const safe = /^[=+\-@\t\r]/.test(text) && typeof value === "string" ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportResponse({ body, fileName, contentType }: HealthExportFile): Response {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

import { createHash } from "node:crypto";

import { HEALTH_LIMITS, type FoodImportFormat } from "@/lib/health/constants";
import { HealthValidationError } from "@/lib/health/errors";
import {
  detectFoodImportFormat,
  parseFoodImport,
  type FoodImportSummary,
  type ImportIssue,
  type SourceUnitHints,
} from "@/lib/health/food-import";
import { MASS_UNIT_VALUES, NUTRIENT_KEYS, NUTRIENTS, type MassUnit } from "@/lib/health/nutrients";

// The two-step food import shared by the web's server actions and the mobile
// API. Preview parses and reports without writing. Commit receives the same raw
// payload again (never rows transformed by the client), re-parses it and checks
// it against the preview's hash, so it writes exactly the rows that were
// previewed.

export const PREVIEW_ROWS = 25;
export const PREVIEW_ISSUES = 50;

export type FoodImportPreviewRow = {
  row: number;
  name: string;
  brand: string | null;
  category: string;
  baseUnit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  status: "ok" | "warning";
};

export type FoodImportPreview = {
  format: FoodImportFormat;
  fileName: string;
  summary: FoodImportSummary;
  rows: FoodImportPreviewRow[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
  payloadHash: string;
};

export type ImportInput = {
  payload: string;
  fileName: string;
  format: FoodImportFormat;
  defaultSource: string | null;
  hints: SourceUnitHints;
};

// Reads the import fields from any form-like source (FormData on the web, a
// multipart request on the API, where `payload` may be text read from an
// uploaded file). Throws HealthValidationError for a missing or oversized file.
export function readImportFields(get: (name: string) => unknown): ImportInput {
  const payload = get("payload");
  if (typeof payload !== "string" || payload.trim() === "") {
    throw new HealthValidationError("invalid", "There's nothing to import.", { payload: "Choose a file or paste some data." });
  }
  const maxBytes = HEALTH_LIMITS.food.importMaxBytesApp;
  if (new TextEncoder().encode(payload).length > maxBytes) {
    throw new HealthValidationError("invalid", "The file is too large.", {
      payload: "The data is larger than 2 MB. Split it, or use the import script.",
    });
  }
  const rawName = get("fileName");
  const fileName = (typeof rawName === "string" && rawName.trim() ? rawName.trim() : "pasted data").slice(0, 200);
  const rawFormat = get("format");
  const format: FoodImportFormat =
    rawFormat === "csv" || rawFormat === "json" ? rawFormat : detectFoodImportFormat(fileName, payload);
  const rawSource = get("defaultSource");
  const defaultSource =
    typeof rawSource === "string" && rawSource.trim() ? rawSource.trim().slice(0, HEALTH_LIMITS.food.sourceMaxLength) : null;

  const hints: SourceUnitHints = {};
  for (const key of NUTRIENT_KEYS) {
    if (!NUTRIENTS[key].micro) continue;
    const value = get(`unit_${key}`);
    if (typeof value === "string" && (MASS_UNIT_VALUES as readonly string[]).includes(value)) {
      hints[key] = value as MassUnit;
    }
  }
  return { payload, fileName, format, defaultSource, hints };
}

// A missing unit hint means the stored unit, so the hash treats them alike:
// the screen filling in defaults after a preview doesn't invalidate it.
export function importHash(input: ImportInput): string {
  const hints = NUTRIENT_KEYS.map((key) => input.hints[key] ?? NUTRIENTS[key].unit).join(",");
  return createHash("sha256")
    .update(`${input.format}\n${input.defaultSource ?? ""}\n${hints}\n${input.payload}`)
    .digest("hex");
}

export function parseImport(input: ImportInput) {
  return parseFoodImport(input.payload, input.format, {
    sourceUnitHints: input.hints,
    defaultSource: input.defaultSource,
    maxBytes: HEALTH_LIMITS.food.importMaxBytesApp,
  });
}

export function buildImportPreview(input: ImportInput): FoodImportPreview {
  const parsed = parseImport(input);
  const warningRows = new Set(parsed.warnings.map((warning) => warning.row));
  return {
    format: input.format,
    fileName: input.fileName,
    summary: parsed.summary,
    rows: parsed.rows.slice(0, PREVIEW_ROWS).map((row) => ({
      row: row.row,
      name: row.name,
      brand: row.brand,
      category: row.category,
      baseUnit: row.baseUnit,
      calories: row.calories,
      proteinG: row.proteinG,
      carbsG: row.carbsG,
      fatG: row.fatG,
      status: warningRows.has(row.row) ? "warning" : "ok",
    })),
    errors: parsed.errors.slice(0, PREVIEW_ISSUES),
    warnings: parsed.warnings.slice(0, PREVIEW_ISSUES),
    payloadHash: importHash(input),
  };
}

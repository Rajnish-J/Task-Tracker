"use client";

import * as React from "react";
import { CheckCircle2, ClipboardPaste, FileUp, Info, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";

import {
  commitFoodImport,
  previewFoodImport,
  type HealthActionResult,
} from "@/app/health-actions";
import { HealthSection, HealthWarning } from "@/components/health/health-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { FOOD_CATEGORY_LABELS, HEALTH_LIMITS, type FoodCategory } from "@/lib/health/constants";
import type { ImportIssue } from "@/lib/health/food-import";
import type { FoodImportPreview } from "@/lib/health/food-import-form";
import type { FoodImportReport } from "@/lib/health/food-import-service";
import { formatGrams, formatKcal } from "@/lib/health/food-format";
import { MASS_UNIT_VALUES, NUTRIENTS, type MassUnit, type NutrientKey } from "@/lib/health/nutrients";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// Upload or paste a CSV/JSON file, preview what would be imported, then
// commit it (spec 4 HT-FOOD-04). Preview never writes. Commit is enabled only
// while the inputs match what was previewed; the server re-parses the raw
// data and checks it against the preview's hash.

const MAX_BYTES = HEALTH_LIMITS.food.importMaxBytesApp;
const FORMAT_ITEMS = [
  { value: "auto", label: "Auto-detect" },
  { value: "csv", label: "CSV" },
  { value: "json", label: "JSON" },
];
const UNIT_ITEMS = MASS_UNIT_VALUES.map((unit) => ({ value: unit, label: unit }));

const PASTE_PLACEHOLDER = `name,category,base_unit,serving_label,serving_size,calories,protein,carbs,sugar,fat,fiber
Roti,grain,g,1 roti,40,297,9.8,46.4,1.9,7.5,4.9
Masala chai,beverage,ml,1 cup,150,47,1.5,7,6.5,1.5,0`;

type Inputs = {
  payload: string;
  fileName: string;
  format: string;
  defaultSource: string;
  hints: Partial<Record<NutrientKey, MassUnit>>;
};

function sameInputs(a: Inputs, b: Inputs): boolean {
  return (
    a.payload === b.payload &&
    a.fileName === b.fileName &&
    a.format === b.format &&
    a.defaultSource === b.defaultSource &&
    JSON.stringify(a.hints) === JSON.stringify(b.hints)
  );
}

function toFormData(inputs: Inputs, payloadHash?: string): FormData {
  const formData = new FormData();
  formData.set("payload", inputs.payload);
  formData.set("fileName", inputs.fileName);
  formData.set("format", inputs.format);
  formData.set("defaultSource", inputs.defaultSource);
  for (const [key, unit] of Object.entries(inputs.hints)) formData.set(`unit_${key}`, unit);
  if (payloadHash) formData.set("payloadHash", payloadHash);
  return formData;
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function FoodImportPanel() {
  const [mode, setMode] = React.useState<"file" | "paste">("file");
  const [fileText, setFileText] = React.useState({ payload: "", fileName: "" });
  const [pasted, setPasted] = React.useState("");
  const [format, setFormat] = React.useState("auto");
  const [defaultSource, setDefaultSource] = React.useState("");
  const [hints, setHints] = React.useState<Partial<Record<NutrientKey, MassUnit>>>({});
  const [inputError, setInputError] = React.useState<string | null>(null);

  const [preview, setPreview] = React.useState<{ data: FoodImportPreview; inputs: Inputs } | null>(null);
  const [report, setReport] = React.useState<FoodImportReport | null>(null);
  const [previewing, startPreview] = React.useTransition();
  const [committing, startCommit] = React.useTransition();

  const inputs: Inputs = {
    payload: mode === "file" ? fileText.payload : pasted,
    fileName: mode === "file" ? fileText.fileName : "pasted data",
    format,
    defaultSource,
    hints,
  };
  const hasPayload = inputs.payload.trim().length > 0;
  const stale = preview !== null && !sameInputs(preview.inputs, inputs);
  const readyRows = preview?.data.summary.validRows ?? 0;
  const busy = previewing || committing;

  async function onFile(file: File | undefined) {
    setInputError(null);
    setReport(null);
    if (!file) return;
    if (!/\.(csv|json)$/i.test(file.name)) {
      setInputError("Choose a .csv or .json file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setInputError(`${file.name} is ${formatSize(file.size)}; the limit here is 2 MB. Split it, or use the import script.`);
      return;
    }
    setFileText({ payload: await file.text(), fileName: file.name });
  }

  function handleFailure(result: Extract<HealthActionResult<unknown>, { ok: false }>) {
    setInputError(result.fieldErrors.payload ?? result.message);
    toast.error(result.message);
  }

  function runPreview() {
    setReport(null);
    if (!hasPayload) {
      setInputError(mode === "file" ? "Choose a file first." : "Paste some data first.");
      return;
    }
    if (byteLength(inputs.payload) > MAX_BYTES) {
      setInputError("The data is larger than 2 MB. Split it, or use the import script.");
      return;
    }
    setInputError(null);
    const snapshot = inputs;
    startPreview(async () => {
      try {
        const result = await previewFoodImport(toFormData(snapshot));
        if (!result.ok) return handleFailure(result);
        // Default the unit choice for unitless micronutrient columns to the
        // stored unit, keeping any choice already made.
        const nextHints = { ...snapshot.hints };
        for (const key of result.data.summary.unitlessColumns) {
          nextHints[key] ??= NUTRIENTS[key].unit as MassUnit;
        }
        // Defaults equal "no hint" on the server (same rows, same hash).
        setHints(nextHints);
        setPreview({ data: result.data, inputs: { ...snapshot, hints: nextHints } });
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("Couldn't preview the file. Please try again.");
      }
    });
  }

  function runCommit() {
    if (!preview || stale) return;
    const { data, inputs: previewed } = preview;
    startCommit(async () => {
      try {
        const result = await commitFoodImport(toFormData(previewed, data.payloadHash));
        if (!result.ok) return handleFailure(result);
        setReport(result.data);
        setPreview(null);
        toast.success(
          `Imported ${data.fileName}: ${result.data.insertedRows} added, ${result.data.updatedRows} updated.`,
        );
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("The import didn't finish. Please try again.");
      }
    });
  }

  return (
    <HealthSection
      icon={Upload}
      title="Import foods"
      description="Upload or paste a CSV or JSON file with nutrition per 100 g (or 100 ml)."
      contentClassName="space-y-4"
    >
      <p className="flex gap-2 text-xs text-muted-foreground">
        <Info className="mt-px size-3.5 shrink-0" />
        Imported foods join the shared catalog that everyone searches. Re-importing a food with the same name and brand
        updates it.
      </p>

      <div role="tablist" aria-label="Import source" className="inline-flex rounded-lg border p-0.5">
        {(
          [
            { value: "file", label: "Upload file", icon: FileUp },
            { value: "paste", label: "Paste", icon: ClipboardPaste },
          ] as const
        ).map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => {
              setMode(value);
              setInputError(null);
            }}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground transition-colors",
              mode === value && "bg-muted text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {mode === "file" ? (
        <label
          htmlFor="food-import-file"
          className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hover:bg-muted/40"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void onFile(event.dataTransfer.files[0]);
          }}
        >
          <FileUp className="size-5 text-muted-foreground" />
          {fileText.fileName ? (
            <>
              <span className="text-sm font-medium">{fileText.fileName}</span>
              <span className="text-xs text-muted-foreground">
                {formatSize(byteLength(fileText.payload))} · click to choose another
              </span>
            </>
          ) : (
            <>
              <span className="text-sm font-medium">Choose a .csv or .json file</span>
              <span className="text-xs text-muted-foreground">or drop it here · up to 2 MB</span>
            </>
          )}
          <input
            id="food-import-file"
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="sr-only"
            aria-invalid={inputError ? true : undefined}
            aria-describedby={inputError ? "food-import-error" : undefined}
            onChange={(event) => {
              void onFile(event.target.files?.[0]);
              // Allow choosing the same file again after editing it on disk.
              event.target.value = "";
            }}
          />
        </label>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor="food-import-paste" className="text-sm font-medium">
            Data
          </label>
          <Textarea
            id="food-import-paste"
            rows={7}
            spellCheck={false}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            placeholder={PASTE_PLACEHOLDER}
            aria-invalid={inputError ? true : undefined}
            aria-describedby={inputError ? "food-import-error" : undefined}
            className="max-h-72 font-mono text-xs"
          />
        </div>
      )}

      {inputError ? (
        <p id="food-import-error" role="alert" className="text-sm text-destructive">
          {inputError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" id="food-import-format-label">
            Format
          </label>
          <Select items={FORMAT_ITEMS} value={format} onValueChange={(next) => next && setFormat(next)}>
            <SelectTrigger aria-labelledby="food-import-format-label" className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FORMAT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="food-import-source" className="text-sm font-medium">
            Source <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id="food-import-source"
            value={defaultSource}
            maxLength={HEALTH_LIMITS.food.sourceMaxLength}
            onChange={(event) => setDefaultSource(event.target.value)}
            placeholder="IFCT 2017"
            className="h-9"
          />
        </div>
      </div>

      {preview && preview.data.summary.unitlessColumns.length > 0 ? (
        <details className="rounded-lg border px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium">
            Units of micronutrient columns
            <span className="ml-1.5 font-normal text-muted-foreground">
              ({preview.data.summary.unitlessColumns.length} without a unit in the header)
            </span>
          </summary>
          <p className="mt-2 text-xs text-muted-foreground">
            Change these only if your file uses different units. Values are converted when stored.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {preview.data.summary.unitlessColumns.map((key) => (
              <div key={key} className="flex items-center justify-between gap-2 text-sm">
                <span id={`food-import-unit-${key}`}>{NUTRIENTS[key].label}</span>
                <Select
                  items={UNIT_ITEMS}
                  value={hints[key] ?? NUTRIENTS[key].unit}
                  onValueChange={(next) => next && setHints((prev) => ({ ...prev, [key]: next as MassUnit }))}
                >
                  <SelectTrigger size="sm" aria-labelledby={`food-import-unit-${key}`} className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {stale ? <span className="mr-auto text-xs text-amber-700 dark:text-amber-300">Changed since the preview. Preview again.</span> : null}
        <Button type="button" variant="outline" size="sm" onClick={runPreview} disabled={busy} aria-busy={previewing || undefined}>
          {previewing ? "Previewing..." : preview ? "Preview again" : "Preview"}
        </Button>
        {preview ? (
          <Button
            type="button"
            size="sm"
            onClick={runCommit}
            disabled={busy || stale || readyRows === 0}
            aria-busy={committing || undefined}
          >
            {committing ? "Importing..." : `Import ${readyRows.toLocaleString("en-US")} ${readyRows === 1 ? "food" : "foods"}`}
          </Button>
        ) : null}
      </div>

      {report ? <ImportResult report={report} /> : null}
      {preview ? <PreviewDetails preview={preview.data} /> : null}
    </HealthSection>
  );
}

function ImportResult({ report }: { report: FoodImportReport }) {
  const items = [
    { label: "Added", value: report.insertedRows },
    { label: "Updated", value: report.updatedRows },
    { label: "Skipped", value: report.skippedRows },
    { label: "Errors", value: report.errorRows },
  ];
  return (
    <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
        Import complete
      </p>
      <dl className="mt-2 grid grid-cols-4 gap-2">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{item.value.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PreviewDetails({ preview }: { preview: FoodImportPreview }) {
  const { summary } = preview;
  const fileProblem = preview.errors.find((error) => error.row === 0);
  const chips = [
    { label: "rows", value: summary.totalRows },
    { label: "ready", value: summary.validRows, tone: "text-emerald-700 dark:text-emerald-300" },
    { label: "errors", value: summary.errorRows, tone: summary.errorRows ? "text-destructive" : undefined },
    { label: "warnings", value: summary.warningRows, tone: summary.warningRows ? "text-amber-700 dark:text-amber-300" : undefined },
    { label: "duplicates", value: summary.duplicateRows },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">
          {preview.fileName} <span className="font-normal text-muted-foreground">({preview.format.toUpperCase()})</span>
        </span>
        {chips.map((chip) => (
          <span key={chip.label} className={cn("tabular-nums text-muted-foreground", chip.tone)}>
            <span className="font-semibold">{chip.value.toLocaleString("en-US")}</span> {chip.label}
          </span>
        ))}
      </div>

      {summary.unknownColumns.length > 0 ? (
        <p className="text-xs text-muted-foreground">Ignored columns: {summary.unknownColumns.join(", ")}</p>
      ) : null}
      {fileProblem && summary.validRows === 0 ? <HealthWarning>{fileProblem.message}</HealthWarning> : null}

      {preview.rows.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table className="min-w-[640px] text-xs">
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Row</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Per</TableHead>
                <TableHead className="text-right">Energy</TableHead>
                <TableHead className="text-right">Protein</TableHead>
                <TableHead className="text-right">Carbs</TableHead>
                <TableHead className="text-right">Fat</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.rows.map((row) => (
                <TableRow key={row.row}>
                  <TableCell className="text-muted-foreground tabular-nums">{row.row}</TableCell>
                  <TableCell className="max-w-48 truncate font-medium">
                    {row.name}
                    {row.brand ? <span className="font-normal text-muted-foreground"> · {row.brand}</span> : null}
                  </TableCell>
                  <TableCell>{FOOD_CATEGORY_LABELS[row.category as FoodCategory] ?? row.category}</TableCell>
                  <TableCell>100 {row.baseUnit}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatKcal(row.calories)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatGrams(row.proteinG)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatGrams(row.carbsG)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatGrams(row.fatG)}</TableCell>
                  <TableCell>
                    {row.status === "ok" ? (
                      <Badge variant="secondary">Ready</Badge>
                    ) : (
                      <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-300">
                        Check
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {summary.validRows > preview.rows.length ? (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              Showing the first {preview.rows.length} of {summary.validRows.toLocaleString("en-US")} rows.
            </p>
          ) : null}
        </div>
      ) : null}

      <IssueList title="Errors" tone="error" issues={preview.errors} total={summary.errorRows} />
      <IssueList title="Warnings" tone="warning" issues={preview.warnings} />
    </div>
  );
}

function IssueList({
  title,
  tone,
  issues,
  total,
}: {
  title: string;
  tone: "error" | "warning";
  issues: ImportIssue[];
  total?: number;
}) {
  if (issues.length === 0) return null;
  const body = (
    <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">
      {issues.map((issue, index) => (
        <li key={`${issue.row}-${issue.field ?? ""}-${index}`} className="flex gap-2">
          {tone === "error" ? <XCircle className="mt-px size-3.5 shrink-0 text-destructive" /> : null}
          <span>
            <span className="font-medium">
              {issue.row === 0 ? "File" : `Row ${issue.row}`}
              {issue.field ? ` · ${issue.field}` : ""}
            </span>
            : {issue.message}
          </span>
        </li>
      ))}
    </ul>
  );
  if (tone === "warning") {
    return (
      <details className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-amber-800 dark:text-amber-200">
          {title} ({issues.length})
        </summary>
        <div className="mt-2">{body}</div>
      </details>
    );
  }
  return (
    <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
      <p className="text-sm font-medium text-destructive">
        {title}
        {total !== undefined && total > 0 ? ` in ${total.toLocaleString("en-US")} ${total === 1 ? "row" : "rows"}` : ""}
        {issues.length >= 50 ? " (first 50 shown)" : ""}
      </p>
      {body}
      <p className="text-xs text-muted-foreground">Rows with errors are skipped. Fix them in the file and import it again.</p>
    </div>
  );
}

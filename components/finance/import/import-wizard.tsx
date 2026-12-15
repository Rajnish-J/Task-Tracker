"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { commitFinanceImport, previewFinanceImport } from "@/app/finance-actions";
import { UndoImportDialog } from "@/components/finance/import/import-history";
import { MappingStep, type AccountMappingRow, type CategoryMappingRow } from "@/components/finance/import/mapping-step";
import { ReviewStep } from "@/components/finance/import/review-step";
import { buttonVariants, Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FINANCE_LIMITS, IMPORT_FORMAT_LABELS } from "@/lib/finance/constants";
import type { ImportDecisions } from "@/lib/finance/import/decisions";
import { type CategoryRef, type MappingChoice } from "@/lib/finance/import/mapping";
import type { ImportPreview, ImportResult } from "@/lib/finance/import/preview-types";
import { normalizeFinanceName } from "@/lib/finance/text";
import { cn } from "@/lib/utils";

// The five-step import wizard (spec 12 FT-IMPORT-07):
//   1 Upload → 2 Source → 3 Mapping → 4 Review → 5 Commit
// The file and the decisions live here, in the browser. Every change re-sends
// both and the server re-parses the file, so what's shown is what a commit
// would do. The server trusts only the decisions.

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: "Upload" },
  { step: 2, label: "Source" },
  { step: 3, label: "Mapping" },
  { step: 4, label: "Review" },
  { step: 5, label: "Commit" },
];

function formFor(file: File, decisions: ImportDecisions | null, fileHash?: string): FormData {
  const form = new FormData();
  form.set("file", file);
  if (decisions) form.set("decisions", JSON.stringify(decisions));
  if (fileHash) form.set("fileHash", fileHash);
  return form;
}

export function ImportWizard() {
  const [step, setStep] = React.useState<Step>(1);
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [extraCategories, setExtraCategories] = React.useState<CategoryRef[]>([]);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const latest = React.useRef(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Leaving with a file loaded and nothing committed loses the review.
  const dirty = preview !== null && result === null;
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function run(next: File, decisions: ImportDecisions | null): Promise<ImportPreview | null> {
    const ticket = ++latest.current;
    setBusy(true);
    setError(null);
    const response = await previewFinanceImport(formFor(next, decisions));
    if (ticket !== latest.current) return null;
    setBusy(false);
    if (!response.ok) {
      setError(response.fieldErrors.file ?? response.message);
      return null;
    }
    setPreview(response.data);
    return response.data;
  }

  async function upload(chosen: File | undefined) {
    if (!chosen) return;
    setFile(chosen);
    setPreview(null);
    setResult(null);
    const data = await run(chosen, null);
    if (data) setStep(2);
  }

  function update(change: (decisions: ImportDecisions) => ImportDecisions) {
    if (!file || !preview) return;
    void run(file, change(preview.decisions));
  }

  async function commit() {
    if (!file || !preview) return;
    setBusy(true);
    setError(null);
    const response = await commitFinanceImport(formFor(file, preview.decisions, preview.fileHash));
    setBusy(false);
    if (!response.ok) {
      setError(response.message);
      toast.error(response.message);
      return;
    }
    setResult(response.data);
    setStep(5);
  }

  const categories = React.useMemo(
    () => (preview ? [...preview.categories, ...extraCategories.filter((c) => !preview.categories.some((p) => p.id === c.id))] : []),
    [preview, extraCategories],
  );

  const blocked = (preview?.blockers.length ?? 0) > 0;
  const nothingToDo = preview ? preview.counts.newRows + preview.counts.checkpoints === 0 : true;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6">
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Import steps">
        {STEPS.map((s) => (
          <li
            key={s.step}
            aria-current={s.step === step ? "step" : undefined}
            className={cn(
              "rounded-full border px-3 py-1",
              s.step === step ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {s.step} {s.label}
          </li>
        ))}
      </ol>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {step === 1 ? (
        <section aria-labelledby="import-upload">
          <h2 id="import-upload" className="sr-only">
            Upload
          </h2>
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void upload(event.dataTransfer.files[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-colors",
              dragging ? "border-primary bg-primary/5" : "hover:bg-muted/40",
            )}
          >
            {busy ? <Loader2 className="size-8 animate-spin" aria-hidden="true" /> : <Upload className="size-8" aria-hidden="true" />}
            <span className="font-medium">{busy ? "Reading your workbook…" : "Drop an Excel workbook here, or choose a file"}</span>
            <span className="text-sm text-muted-foreground">
              .xlsx up to {FINANCE_LIMITS.importMaxBytes / (1024 * 1024)} MB. Monthly sheets or a Money Manager export.
            </span>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </section>
      ) : null}

      {preview && step === 2 ? (
        <section aria-labelledby="import-source" className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <FileSpreadsheet className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-medium">{preview.fileName}</p>
              <p className="text-sm text-muted-foreground">
                {IMPORT_FORMAT_LABELS[preview.format]} · {preview.counts.considered} rows
                {preview.dateRange ? ` · ${preview.dateRange.min} to ${preview.dateRange.max}` : ""}
              </p>
            </div>
          </div>

          <h2 id="import-source" className="font-semibold">
            Source
          </h2>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Sheets to include</legend>
            {preview.sheets.map((sheet) => (
              <label key={sheet.name} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={sheet.isData && preview.decisions.options.sheets.includes(sheet.name)}
                  disabled={!sheet.isData || busy}
                  onCheckedChange={(checked) =>
                    update((d) => ({
                      ...d,
                      options: {
                        ...d.options,
                        sheets: checked === true ? [...d.options.sheets, sheet.name] : d.options.sheets.filter((n) => n !== sheet.name),
                      },
                    }))
                  }
                />
                <span>{sheet.name}</span>
                <span className="text-muted-foreground">
                  {sheet.isData ? `${sheet.rowCount} rows` : "used for cross-check"}
                </span>
              </label>
            ))}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">From</span>
              <Input
                type="date"
                value={preview.decisions.options.from ?? ""}
                min={preview.dateRange?.min}
                max={preview.dateRange?.max}
                onChange={(event) => update((d) => ({ ...d, options: { ...d.options, from: event.target.value || null } }))}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">To</span>
              <Input
                type="date"
                value={preview.decisions.options.to ?? ""}
                min={preview.dateRange?.min}
                max={preview.dateRange?.max}
                onChange={(event) => update((d) => ({ ...d, options: { ...d.options, to: event.target.value || null } }))}
              />
            </label>
          </div>

          <div className="space-y-1 text-sm">
            <span className="font-medium">Default account</span>
            <p className="text-muted-foreground">Used for rows in files without an account column.</p>
            <Select
              value={preview.decisions.options.defaultAccountId ?? ""}
              onValueChange={(value) => update((d) => ({ ...d, options: { ...d.options, defaultAccountId: String(value) } }))}
            >
              <SelectTrigger aria-label="Default account" className="h-9 w-64">
                <SelectValue placeholder="Choose an account" />
              </SelectTrigger>
              <SelectContent>
                {preview.accountOptions.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>
      ) : null}

      {preview && step === 3 ? (
        <section aria-labelledby="import-mapping">
          <h2 id="import-mapping" className="mb-3 font-semibold">
            Mapping
          </h2>
          <MappingStep
            rows={preview.categoryMappings.map((m): CategoryMappingRow => ({ usage: m.usage, origin: m.origin, choice: m.choice }))}
            accounts={preview.accountMappings.map((a): AccountMappingRow => ({ source: a.source, count: a.count, target: a.target, origin: a.origin }))}
            categories={categories}
            accountOptions={preview.accountOptions}
            onChoose={(keyId: string, choice: MappingChoice) => update((d) => ({ ...d, categories: { ...d.categories, [keyId]: choice } }))}
            onChooseAccount={(source, target) =>
              update((d) => ({ ...d, accounts: { ...d.accounts, [normalizeFinanceName(source)]: target } }))
            }
            onCategoryCreated={(category) => setExtraCategories((list) => [...list, category])}
          />
        </section>
      ) : null}

      {preview && step === 4 ? (
        <section aria-labelledby="import-review">
          <h2 id="import-review" className="mb-3 font-semibold">
            Review
          </h2>
          <ReviewStep
            preview={preview}
            asIncome={new Set(preview.decisions.asIncome)}
            onInclude={(key, included) => update((d) => ({ ...d, include: { ...d.include, [key]: included } }))}
            onAsIncome={(key, asIncome) =>
              update((d) => ({
                ...d,
                asIncome: asIncome ? [...d.asIncome, key] : d.asIncome.filter((k) => k !== key),
              }))
            }
          />
        </section>
      ) : null}

      {step === 5 && result ? <ResultCard result={result} onUndone={() => { setResult(null); setPreview(null); setFile(null); setStep(1); }} /> : null}

      {step > 1 && step < 5 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button type="button" variant="outline" disabled={busy} onClick={() => setStep((step - 1) as Step)}>
            Back
          </Button>
          <div className="flex items-center gap-3">
            {busy ? <Loader2 className="size-4 animate-spin" aria-label="Working" /> : null}
            {blocked && step >= 3 ? <p className="text-sm text-destructive">{preview?.blockers[0]}</p> : null}
            {step < 4 ? (
              <Button type="button" disabled={busy || (step === 3 && blocked) || (step === 2 && (preview?.decisions.options.sheets.length ?? 0) === 0)} onClick={() => setStep((step + 1) as Step)}>
                Next
              </Button>
            ) : (
              <Button type="button" disabled={busy || blocked || nothingToDo} onClick={() => void commit()}>
                Import {preview?.counts.newRows ?? 0} transactions
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ResultCard({ result, onUndone }: { result: ImportResult; onUndone: () => void }) {
  const [undoing, setUndoing] = React.useState(false);
  return (
    <section aria-labelledby="import-done" className="space-y-4 rounded-xl border p-6">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="size-6 text-emerald-600" aria-hidden="true" />
        <h2 id="import-done" className="text-lg font-semibold">
          Import complete
        </h2>
      </div>
      <p className="text-sm text-muted-foreground">{result.fileName}</p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Transactions added" value={result.inserted} />
        <Stat label="Balance adjustments" value={result.adjustments} />
        <Stat label="Opening balances" value={result.openings} />
        <Stat label="Skipped duplicates" value={result.duplicates} />
        <Stat label="Balance checks that match" value={result.matches} />
        <Stat label="Rows with errors" value={result.errors} />
        <Stat label="Accounts created" value={result.createdAccounts} />
      </dl>
      <div className="flex flex-wrap gap-3">
        <Link href="/finance/transactions" className={buttonVariants()}>
          View transactions
        </Link>
        <Button type="button" variant="outline" onClick={() => setUndoing(true)}>
          Undo import
        </Button>
      </div>
      {undoing ? (
        <UndoImportDialog
          batch={{
            id: result.batchId,
            fileName: result.fileName,
            createdAt: new Date().toISOString(),
            liveTransactions: result.inserted + result.adjustments,
            editedTransactions: 0,
          }}
          onOpenChange={setUndoing}
          onDone={onUndone}
        />
      ) : null}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value.toLocaleString("en-IN")}</dd>
    </div>
  );
}


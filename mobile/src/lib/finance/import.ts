import { CREATE_ACCOUNT, type ImportDecisions } from "@/lib/finance/import/decisions";
import { checkMappingChoice, mappingKeyId, type MappingChoice } from "@/lib/finance/import/mapping";
import type { ImportPreview, PreviewRow } from "./types";
import { FINANCE_LIMITS } from "@/lib/finance/constants";

export { CREATE_ACCOUNT, mappingKeyId };

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// A file the picker chose, checked the way the server will (an .xlsx of at most 5 MB).
export function checkPicked(file: { name: string; size?: number | null }): string | null {
  if (!/\.xlsx$/i.test(file.name)) return "Upload an Excel workbook (.xlsx). CSV and older .xls files aren't supported.";
  if (file.size && file.size > FINANCE_LIMITS.importMaxBytes) return `The file is larger than ${FINANCE_LIMITS.importMaxBytes / (1024 * 1024)} MB.`;
  return null;
}

// The multipart body the preview and commit routes read: the file, the decisions and, on commit, the hash.
export function importForm(file: { uri: string; name: string; mimeType?: string | null }, decisions: ImportDecisions | null, fileHash?: string): FormData {
  const form = new FormData();
  form.append("file", { uri: file.uri, name: file.name, type: file.mimeType ?? XLSX_MIME } as unknown as Blob);
  if (decisions) form.append("decisions", JSON.stringify(decisions));
  if (fileHash) form.append("fileHash", fileHash);
  return form;
}

// Category mapping rows that still need an answer (the web's "Needs a category").
export const unmappedCategories = (p: ImportPreview) => p.categoryMappings.filter((m) => m.choice === null);

// Choosing a category for a mapping key; refused the way the web refuses it.
export function chooseCategory(p: ImportPreview, decisions: ImportDecisions, keyId: string, choice: MappingChoice): { decisions: ImportDecisions; error: string | null } {
  const usage = p.categoryMappings.find((m) => mappingKeyId(m.usage.key) === keyId);
  const error = usage ? checkMappingChoice(usage.usage.key.kind, choice, p.categories) : null;
  if (error) return { decisions, error };
  return { decisions: { ...decisions, categories: { ...decisions.categories, [keyId]: choice } }, error: null };
}

export const chooseAccount = (decisions: ImportDecisions, source: string, target: string): ImportDecisions => ({ ...decisions, accounts: { ...decisions.accounts, [source]: target } });
export const toggleRow = (decisions: ImportDecisions, row: Pick<PreviewRow, "key" | "included">): ImportDecisions => ({ ...decisions, include: { ...decisions.include, [row.key]: !row.included } });
export const toggleSheet = (decisions: ImportDecisions, sheet: string): ImportDecisions => {
  const on = decisions.options.sheets.includes(sheet);
  return { ...decisions, options: { ...decisions.options, sheets: on ? decisions.options.sheets.filter((s) => s !== sheet) : [...decisions.options.sheets, sheet] } };
};

// Whether Import can be pressed: nothing blocking, something to write, and every category answered.
export function canCommit(p: ImportPreview): boolean {
  return p.blockers.length === 0 && unmappedCategories(p).length === 0 && p.counts.newRows + p.counts.checkpoints + p.counts.openings + p.counts.adjustments > 0;
}

export const statusLabel = (s: PreviewRow["status"]): string =>
  ({ new: "New", checkpoint: "Balance check", possible_duplicate: "Possible duplicate", already_imported: "Already imported", error: "Error", blocked: "Blocked" })[s];

// Export file names and the query the export route reads.
export type ExportFormat = "xlsx" | "csv";
export type ExportRange = "all" | "year" | "12m";
export function exportQuery(format: ExportFormat, range: ExportRange, today: string): Record<string, string> {
  const q: Record<string, string> = { format };
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  if (range === "year") { q.from = `${y}-01`; q.to = today.slice(0, 7); }
  if (range === "12m") {
    const idx = y * 12 + (m - 1) - 11;
    q.from = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
    q.to = today.slice(0, 7);
  }
  return q;
}
export const exportFileName = (format: ExportFormat, today: string) => `finance-export-${today}.${format}`;

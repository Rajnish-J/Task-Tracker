import { useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { formatMoney } from "@/lib/finance/money";
import { IMPORT_FORMAT_LABELS } from "@/lib/finance/constants";
import { mappingKeyId as keyId } from "@/lib/finance/import/mapping";

import { Card } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { Section } from "~/components/ui/choice";
import { Button, ErrorText } from "~/components/ui/form";
import { FormScroll } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiPost } from "~/lib/api/client";
import { canCommit, chooseAccount, chooseCategory, CREATE_ACCOUNT, checkPicked, importForm, statusLabel, toggleRow, toggleSheet, unmappedCategories, XLSX_MIME } from "~/lib/finance/import";
import type { ImportPreview, ImportResult } from "~/lib/finance/types";
import { useImportHistory } from "~/lib/finance/use-import";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";
import type { ImportDecisions } from "@/lib/finance/import/decisions";

type Picked = { uri: string; name: string; mimeType?: string | null };

// Pick an .xlsx, review what the server read (the same preview the web shows), map categories and accounts, then import.
export default function ImportScreen() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const history = useImportHistory();
  const [file, setFile] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [decisions, setDecisions] = useState<ImportDecisions | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRows, setShowRows] = useState(false);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const money = (n: number) => formatMoney(n);

  const run = async (f: Picked, d: ImportDecisions | null) => {
    setBusy(true);
    setError(null);
    try {
      const p = await apiPost<ImportPreview>("/finance/import/preview", importForm(f, d));
      setPreview(p);
      setDecisions(d ?? p.decisions);
      return p;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't read that file.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: [XLSX_MIME, "application/octet-stream"], copyToCacheDirectory: true });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const bad = checkPicked(a);
    if (bad) return setError(bad);
    const f = { uri: a.uri, name: a.name, mimeType: a.mimeType };
    setFile(f); setResult(null);
    await run(f, null);
  };

  const change = (next: ImportDecisions) => { setDecisions(next); if (file) void run(file, next); };

  const commit = async () => {
    if (!file || !preview || !decisions) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<ImportResult>("/finance/import/commit", importForm(file, decisions, preview.fileHash));
      hapticSave();
      setResult(r); setPreview(null); setFile(null);
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: `Imported ${r.inserted} transactions` });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't import. Nothing was saved.");
    } finally {
      setBusy(false);
    }
  };

  const undo = async (id: string, name: string) => {
    if (!(await confirm({ title: `Undo the import of ${name}?`, message: "Its transactions are deleted. Ones you edited since are kept out of this.", confirmLabel: "Undo import", destructive: true }))) return;
    try { await apiDelete(`/finance/import/${id}`); await qc.invalidateQueries({ queryKey: ["finance"] }); toast({ message: "Import undone" }); } catch (e) { toast({ message: e instanceof ApiError ? e.message : "Couldn't undo.", tone: "error" }); }
  };

  const accountOptions = (preview?.accountOptions ?? []).map((a) => ({ value: a.id, label: a.name }));

  return (
    <FormScroll>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Import from Excel</Text>
      <Text style={muted}>Pick a workbook with monthly sheets or a Money Manager export. Nothing is saved until you press Import.</Text>
      <Button title={file ? "Choose a different file" : "Choose an .xlsx file"} busy={busy && !preview} onPress={() => void pick()} />
      <ErrorText>{error}</ErrorText>

      {result ? (
        <Card title="Import finished">
          <Text style={muted}>{result.inserted} transactions imported · {result.adjustments} balance adjustments · {result.openings} opening balances · {result.duplicates} duplicates skipped · {result.errors} rows with errors{result.createdAccounts ? ` · ${result.createdAccounts} accounts created` : ""}</Text>
          <Button title="See your transactions" onPress={() => router.replace("/finance/transactions")} />
        </Card>
      ) : null}

      {busy && !preview ? <SkeletonRows count={3} /> : null}

      {preview && decisions ? (
        <>
          <Card title={preview.fileName}>
            <Text style={muted}>{IMPORT_FORMAT_LABELS[preview.format]}{preview.dateRange ? ` · ${preview.dateRange.min} to ${preview.dateRange.max}` : ""}</Text>
            <Text style={muted}>
              {preview.counts.newRows} new · {preview.counts.checkpoints} balance checks · {preview.counts.possibleDuplicates} possible duplicates · {preview.counts.alreadyImported} already imported · {preview.counts.errors} errors · {preview.counts.excluded} left out
            </Text>
            {preview.blockers.map((b) => <ErrorText key={b}>{b}</ErrorText>)}
            {preview.errors.slice(0, 5).map((e, i) => <Text key={i} style={muted}>{e.sheet} row {e.rowNumber}: {e.message}</Text>)}
          </Card>

          {preview.sheets.length > 1 ? (
            <Section title="Sheets">
              {preview.sheets.map((s) => {
                const on = decisions.options.sheets.includes(s.name);
                return (
                  <Pressable key={s.name} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => change(toggleSheet(decisions, s.name))} style={{ minHeight: 48, justifyContent: "center" }}>
                    <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{on ? "☑" : "☐"} {s.name}</Text>
                  </Pressable>
                );
              })}
            </Section>
          ) : null}

          {preview.categoryMappings.length ? (
            <Section title={`Categories${unmappedCategories(preview).length ? ` · ${unmappedCategories(preview).length} need an answer` : ""}`}>
              {preview.categoryMappings.map((m) => {
                const id = keyId(m.usage.key);
                const current = decisions.categories[id] ?? m.choice;
                const options = preview.categories.filter((c) => c.parentId === null && c.kind === m.usage.key.kind).map((c) => ({ value: c.id, label: c.name }));
                return (
                  <View key={id} style={{ gap: 4 }}>
                    <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{m.usage.categoryLabel}{m.usage.subcategoryLabel ? ` › ${m.usage.subcategoryLabel}` : ""} <Text style={muted}>· {m.usage.count} rows · {money(m.usage.totalMinor)}</Text></Text>
                    <Chips
                      label="Maps to" value={current?.categoryId ?? ""} options={options}
                      onChange={(v) => { if (!v) return; const r = chooseCategory(preview, decisions, id, { categoryId: v, subcategoryId: null }); if (r.error) setError(r.error); else change(r.decisions); }}
                    />
                  </View>
                );
              })}
            </Section>
          ) : null}

          {preview.accountMappings.length ? (
            <Section title="Accounts">
              {preview.accountMappings.map((a) => (
                <Chips
                  key={a.source} label={`${a.source} (${a.count} rows)`} value={decisions.accounts[a.source] ?? a.target ?? ""}
                  options={[...accountOptions, { value: CREATE_ACCOUNT, label: "Create new" }]} onChange={(v) => v && change(chooseAccount(decisions, a.source, v))}
                />
              ))}
            </Section>
          ) : null}

          <Section title="Check by month">
            {preview.months.map((m) => (
              <Text key={m.month} style={muted}>
                {m.month} · income {money(m.incomeMinor)} · spent {money(m.spentMinor)}{m.matchesSummary === null ? "" : m.matchesSummary ? " · matches the file's Summary" : " · differs from the file's Summary"}
              </Text>
            ))}
          </Section>

          <Button title={showRows ? "Hide rows" : `Review ${preview.rows.length} rows`} variant="outline" onPress={() => setShowRows(!showRows)} />
          {showRows ? (
            <Section title="Rows">
              {preview.rows.slice(0, 200).map((r) => (
                <Pressable key={r.key} accessibilityRole="checkbox" accessibilityState={{ checked: r.included }} disabled={r.status === "error" || r.status === "blocked"} onPress={() => change(toggleRow(decisions, r))} style={{ minHeight: 48, justifyContent: "center", opacity: r.included ? 1 : 0.5 }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium }}>{r.included ? "☑" : "☐"} {r.date} · {r.description || r.category} · {money(r.amountMinor)}</Text>
                  <Text style={muted}>{statusLabel(r.status)}{r.message ? ` · ${r.message}` : ""}{r.match ? ` · like ${r.match.date} ${r.match.description}` : ""}</Text>
                </Pressable>
              ))}
              {preview.rows.length > 200 ? <Text style={muted}>Showing the first 200 of {preview.rows.length} rows.</Text> : null}
            </Section>
          ) : null}

          <Button title={busy ? "Working…" : "Import"} busy={busy} disabled={!canCommit(preview)} onPress={() => void commit()} />
        </>
      ) : null}

      <Card title="Past imports">
        {history.isLoading ? <SkeletonRows count={2} /> : history.isError ? <ErrorState onRetry={() => void history.refetch()} /> : !history.data?.length ? <Text style={muted}>No imports yet.</Text> : history.data.map((h) => (
          <View key={h.id} style={{ gap: 4, paddingVertical: 4 }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{h.fileName} · {h.status}</Text>
            <Text style={muted}>{new Date(h.createdAt).toLocaleDateString()} · {h.insertedRows} imported · {h.liveTransactions} still in your data{h.editedTransactions ? ` (${h.editedTransactions} edited)` : ""}</Text>
            {h.status === "completed" ? (
              h.blockedBy ? <Text style={muted}>Undo {h.blockedBy.fileName} first.</Text> : <Button title="Undo import" variant="outline" onPress={() => void undo(h.id, h.fileName)} />
            ) : null}
          </View>
        ))}
      </Card>
    </FormScroll>
  );
}

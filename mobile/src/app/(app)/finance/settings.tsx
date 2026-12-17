import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";

import { Card } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { FormScroll } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiGet, apiPatch } from "~/lib/api/client";
import { exportFileName, exportQuery, type ExportFormat, type ExportRange } from "~/lib/finance/import";
import { shareApiFile } from "~/lib/finance/files";
import { toDateString } from "~/lib/ui/datetime";
import { validateDefaultAccount, validateDeleteAll } from "~/lib/finance/categories";
import type { FinanceSettings } from "~/lib/finance/types";
import { useAccounts } from "~/lib/finance/use-accounts";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";

// Finance settings: the default account the add form starts on, categories, and deleting all finance data.
export default function FinanceSettingsScreen() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const s = useQuery({ queryKey: ["finance", "settings"], queryFn: () => apiGet<FinanceSettings>("/finance/settings") });
  const accounts = useAccounts();
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [range, setRange] = useState<ExportRange>("all");
  const [exporting, setExporting] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  if (s.isLoading || accounts.isLoading) return <SkeletonRows />;
  if (s.isError || !s.data || !accounts.data) return <ErrorState onRetry={() => { void s.refetch(); void accounts.refetch(); }} />;
  const options = accounts.data.filter((a) => !a.archivedAt).map((a) => ({ value: a.id, label: a.name }));

  const changeDefault = async (id: string) => {
    if (!id || id === s.data?.defaultAccountId) return;
    const e = validateDefaultAccount(id);
    if (Object.keys(e).length) return setError(Object.values(e)[0]);
    try {
      await apiPatch("/finance/settings", { defaultAccountId: id });
      hapticSave();
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: "Default account saved" });
      setError(null);
    } catch (err) { toast({ message: err instanceof ApiError ? err.message : "Couldn't save.", tone: "error" }); }
  };

  const exportData = async () => {
    const today = toDateString(new Date());
    setExporting(true);
    try {
      await shareApiFile("/finance/export", exportQuery(format, range, today), exportFileName(format, today));
    } catch (err) { toast({ message: err instanceof Error ? err.message : "Couldn't export.", tone: "error" }); } finally { setExporting(false); }
  };

  const deleteAll = async () => {
    const e = validateDeleteAll(typed);
    if (Object.keys(e).length) return setError(Object.values(e)[0]);
    try {
      await apiDelete("/finance/data", { confirmation: typed });
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: "All finance data deleted" });
      router.replace("/finance");
    } catch (err) { toast({ message: err instanceof ApiError ? err.message : "Couldn't delete.", tone: "error" }); }
  };

  return (
    <FormScroll>
      <Card title="Default account">
        <Text style={muted}>The add form starts on your default account.</Text>
        <Chips label="Default account" value={s.data.defaultAccountId ?? ""} options={options} onChange={(v) => void changeDefault(v)} />
      </Card>
      <Card title="Categories">
        <Text style={muted}>Rename, add, merge, reorder or archive them.</Text>
        <Button title="Manage categories" variant="outline" onPress={() => router.push("/finance/categories")} />
      </Card>
      <Card title="Export">
        <Text style={muted}>Download your transactions and share the file from Android&apos;s share sheet. Re-importing an export creates nothing twice.</Text>
        <Chips label="Format" value={format} options={[{ value: "xlsx", label: "Excel (.xlsx)" }, { value: "csv", label: "CSV" }]} onChange={(v) => v && setFormat(v)} />
        <Chips label="Period" value={range} options={[{ value: "all", label: "All time" }, { value: "year", label: "This year" }, { value: "12m", label: "Last 12 months" }]} onChange={(v) => v && setRange(v)} />
        <Button title="Export and share" busy={exporting} onPress={() => void exportData()} />
      </Card>
      <Card title="Import">
        <Text style={muted}>Bring in a spreadsheet of past transactions.</Text>
        <Button title="Import from Excel" variant="outline" onPress={() => router.push("/finance/import")} />
      </Card>
      <Card title="Delete all finance data">
        <Text style={muted}>Removes every transaction, account, budget, recurring item and category. Type DELETE to confirm.</Text>
        <Field label="Confirmation" value={typed} autoCapitalize="characters" onChangeText={(v) => { setTyped(v); setError(null); }} />
        <ErrorText>{error}</ErrorText>
        <Button title="Delete everything" variant="destructive" onPress={() => void deleteAll()} />
      </Card>
    </FormScroll>
  );
}

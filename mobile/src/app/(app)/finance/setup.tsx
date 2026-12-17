import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Choice, Section } from "~/components/ui/choice";
import { DateField } from "~/components/ui/date-field";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { FormScroll, SelectField } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost } from "~/lib/api/client";
import {
  ACCOUNT_TYPE_OPTIONS, SETUP_MAX_ACCOUNTS, setupBody, starterRows, validateAccounts, type SetupInput, type SetupRow,
} from "~/lib/finance/setup";
import { useFinanceSetup } from "~/lib/finance/use-setup";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { useTheme } from "~/theme/theme";

type Step = "start" | "accounts" | "categories";

// First-run setup: how to start → accounts → categories. Everything stays editable afterwards.
export default function Setup() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const q = useFinanceSetup();
  const today = useMemo(() => toDateString(new Date()), []);
  const nextId = useRef(3);
  const [step, setStep] = useState<Step>("start");
  const [rows, setRows] = useState<SetupRow[]>(() => starterRows(today));
  const [defaultId, setDefaultId] = useState(1);
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const categories = q.data.categories;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 14 };

  const update = (id: number, patch: Partial<SetupRow>) => {
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    setError(null);
  };
  const remove = (id: number) => {
    setRows((r) => r.filter((x) => x.id !== id));
    if (defaultId === id) setDefaultId(rows.find((x) => x.id !== id)?.id ?? 0);
  };
  const input = (mode: SetupInput["mode"]): SetupInput => ({ mode, rows, defaultId, dropped, categories });

  const accountsNext = () => {
    const message = validateAccounts(input("fresh"));
    if (message) return setError(message);
    setError(null);
    setStep("categories");
  };

  const submit = async (mode: SetupInput["mode"]) => {
    setBusy(true);
    try {
      await apiPost("/finance/setup", setupBody(input(mode)));
      hapticSave();
      await qc.invalidateQueries({ queryKey: ["finance"] });
      toast({ message: "You're all set" });
      router.replace(mode === "import" ? "/finance/import" : "/finance");
    } catch (e) {
      const message = e instanceof ApiError ? (Object.values(e.fieldErrors)[0] ?? e.message) : "Couldn't finish setup. Please try again.";
      setError(message);
      if (mode === "fresh") setStep("accounts");
    } finally {
      setBusy(false);
    }
  };

  if (step === "start") {
    return (
      <FormScroll>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Set up your finances</Text>
        <Text style={muted}>Your accounts and opening balances, so every month carries forward correctly.</Text>
        <Section title="Import from Excel">
          <Text style={muted}>Best if you already track in a spreadsheet. We add the default categories and a Bank account, then take you to the importer.</Text>
          <Button title="Import from Excel" busy={busy} onPress={() => void submit("import")} />
        </Section>
        <Section title="Start fresh">
          <Text style={muted}>Set up your accounts and opening balances, pick your categories, and start adding transactions.</Text>
          <Button title="Start fresh" variant="outline" disabled={busy} onPress={() => setStep("accounts")} />
        </Section>
        <ErrorText>{error}</ErrorText>
      </FormScroll>
    );
  }

  if (step === "accounts") {
    return (
      <FormScroll>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Your accounts</Text>
        <Text style={muted}>Enter what each one holds today. A balance can be zero or negative (an overdrawn card).</Text>
        {rows.map((row) => (
          <Section key={row.id} title={row.name || "New account"}>
            <Field label="Name" value={row.name} maxLength={FINANCE_LIMITS.maxNameLength} autoCapitalize="words" onChangeText={(v) => update(row.id, { name: v })} />
            <SelectField label="Type" value={row.type} options={ACCOUNT_TYPE_OPTIONS} onChange={(v) => update(row.id, { type: v })} />
            <Field
              label="Opening balance" value={row.openingBalance} placeholder="₹0" keyboardType="numbers-and-punctuation"
              onChangeText={(v) => update(row.id, { openingBalance: v })}
            />
            <DateField label="As of" value={row.openingDate} onChange={(v) => update(row.id, { openingDate: v })} />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Button title={defaultId === row.id ? "Default account" : "Make default"} variant="outline" disabled={defaultId === row.id} onPress={() => setDefaultId(row.id)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Remove" variant="outline" disabled={rows.length === 1} onPress={() => remove(row.id)} />
              </View>
            </View>
          </Section>
        ))}
        <Button
          title="Add account" variant="outline" disabled={rows.length >= SETUP_MAX_ACCOUNTS}
          onPress={() => setRows((r) => [...r, { id: nextId.current++, name: "", type: "bank", openingBalance: "", openingDate: `${today.slice(0, 7)}-01` }])}
        />
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}><Button title="Back" variant="outline" onPress={() => { setError(null); setStep("start"); }} /></View>
          <View style={{ flex: 1 }}><Button title="Next" onPress={accountsNext} /></View>
        </View>
      </FormScroll>
    );
  }

  const kept = categories.filter((c) => !dropped.has(c.key)).length;
  return (
    <FormScroll>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Your categories</Text>
      <Text style={muted}>Untick any you don&apos;t want. You can rename, add, merge or remove them later in Settings.</Text>
      {(["expense", "income"] as const).map((kind) => (
        <Section key={kind} title={kind === "expense" ? "Expense" : "Income"}>
          {categories.filter((c) => c.kind === kind).map((c) => {
            const keep = !dropped.has(c.key);
            return (
              <Pressable
                key={c.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keep }}
                onPress={() => setDropped((d) => { const n = new Set(d); if (keep) n.add(c.key); else n.delete(c.key); return n; })}
                style={{ minHeight: 48, justifyContent: "center", opacity: keep ? 1 : 0.5 }}
              >
                <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{keep ? "☑" : "☐"} {c.icon} {c.name}</Text>
                {c.subcategories.length ? <Text style={muted}>{c.subcategories.join(" · ")}</Text> : null}
              </Pressable>
            );
          })}
        </Section>
      ))}
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Button title="Back" variant="outline" disabled={busy} onPress={() => setStep("accounts")} /></View>
        <View style={{ flex: 2 }}><Button title={`Finish setup (${kept})`} busy={busy} onPress={() => void submit("fresh")} /></View>
      </View>
    </FormScroll>
  );
}

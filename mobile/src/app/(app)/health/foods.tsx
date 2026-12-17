import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { Button } from "~/components/ui/form";
import { Choice } from "~/components/ui/choice";
import { TextField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { apiGet } from "~/lib/api/client";
import { nextPage, SCOPE_OPTIONS } from "~/lib/health/foods";
import { useTheme } from "~/theme/theme";
import type { FoodCatalogPage } from "~/lib/health/types";

// The food catalog plus the user's own foods, a page at a time.
export default function Foods() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"all" | "custom" | "catalog">("all");
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const foods = useInfiniteQuery({
    queryKey: ["health", "foods", q, scope],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => apiGet<FoodCatalogPage>("/health/foods", { q: q || undefined, scope, page: pageParam }),
    getNextPageParam: nextPage,
  });
  const rows = foods.data?.pages.flatMap((p) => p.rows) ?? [];
  const total = foods.data?.pages[0]?.total ?? 0;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={foods.isRefetching} onRefresh={() => void foods.refetch()} />}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="+ New food" onPress={() => router.push("/health/food-form")} /></View>
        <View style={{ flex: 1 }}><Button title="Import" variant="outline" onPress={() => router.push("/health/food-import")} /></View>
      </View>
      <TextField label="Search" value={search} onChangeText={setSearch} placeholder="Search foods" />
      <Choice label="Show" value={scope} options={SCOPE_OPTIONS.map((o) => ({ ...o }))} onChange={setScope} />
      {foods.isLoading ? <SkeletonRows /> : foods.isError ? <ErrorState onRetry={() => void foods.refetch()} /> : (
        <>
          <Text style={muted}>{total} food{total === 1 ? "" : "s"}</Text>
          {rows.map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Edit ${f.name}`} onPress={() => router.push({ pathname: "/health/food-form", params: { id: f.id } })}
              style={{ minHeight: 56, justifyContent: "center", padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
              <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{f.name}{f.isCustom ? " · mine" : ""}</Text>
              <Text style={muted}>{f.brand ? `${f.brand} · ` : ""}{Math.round(f.calories)} kcal · P {f.proteinG} · C {f.carbsG} · F {f.fatG} per 100 {f.baseUnit}</Text>
            </Pressable>
          ))}
          {rows.length === 0 ? <Text style={muted}>No foods match.</Text> : null}
          {foods.hasNextPage ? <Button title="Load more" variant="outline" busy={foods.isFetchingNextPage} onPress={() => void foods.fetchNextPage()} /> : null}
        </>
      )}
    </ScrollView>
  );
}

import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, Text, View } from "react-native";

import { Button } from "~/components/ui/form";
import { listState } from "~/lib/ui/paging";
import { useTheme } from "~/theme/theme";

export function Skeleton({ height = 16, width = "100%" }: { height?: number; width?: number | `${number}%` }) {
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no" style={{ height, width, borderRadius: 6, backgroundColor: colors.muted, opacity: pulse }} />;
}

export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <View accessibilityLabel="Loading" style={{ gap: 12, padding: 16 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ gap: 6 }}>
          <Skeleton width="60%" />
          <Skeleton height={12} width="35%" />
        </View>
      ))}
    </View>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 8, padding: 32 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17, textAlign: "center" }}>{title}</Text>
      {hint ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center" }}>{hint}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorState({ message = "Couldn't load this.", onRetry }: { message?: string; onRetry: () => void }) {
  const { colors, font } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ alignItems: "center", gap: 12, padding: 32 }}>
      <Text style={{ color: colors.destructive, fontFamily: font.medium, textAlign: "center" }}>{message}</Text>
      <Button title="Retry" variant="outline" onPress={onRetry} />
    </View>
  );
}

/** FlashList with loading, empty, error (Retry), pull-to-refresh and end-reached paging. */
export function DataList<T>({
  data, renderItem, keyExtractor, isLoading, isError, errorMessage, onRetry, onRefresh, refreshing, onEndReached, loadingMore,
  emptyTitle = "Nothing here yet", emptyHint, emptyAction, header,
}: {
  data: T[]; renderItem: ListRenderItem<T>; keyExtractor: (item: T) => string;
  isLoading: boolean; isError: boolean; errorMessage?: string; onRetry: () => void;
  onRefresh?: () => void; refreshing?: boolean; onEndReached?: () => void; loadingMore?: boolean;
  emptyTitle?: string; emptyHint?: string; emptyAction?: ReactNode; header?: ReactNode;
}) {
  const state = listState({ isLoading, isError, count: data.length });
  if (state === "loading") return <SkeletonRows />;
  if (state === "error") return <ErrorState message={errorMessage} onRetry={onRetry} />;
  return (
    <FlashList
      data={data}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      ListHeaderComponent={header ? <>{header}</> : undefined}
      ListEmptyComponent={<EmptyState title={emptyTitle} hint={emptyHint} action={emptyAction} />}
      ListFooterComponent={loadingMore ? <ActivityIndicator style={{ padding: 16 }} /> : undefined}
      onRefresh={onRefresh}
      refreshing={!!refreshing}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
    />
  );
}

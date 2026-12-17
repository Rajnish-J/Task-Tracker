import { useInfiniteQuery, type QueryKey } from "@tanstack/react-query";

export type Page<T> = { items: T[]; nextCursor: string | null };

/** Cursor paging over any endpoint that returns { items, nextCursor }. */
export function useCursorList<T>(key: QueryKey, fetchPage: (cursor: string | null) => Promise<Page<T>>) {
  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    getNextPageParam: (last) => last.nextCursor,
  });
  return {
    items: flatten(q.data?.pages),
    isLoading: q.isLoading,
    isError: q.isError,
    error: q.error,
    refreshing: q.isRefetching && !q.isFetchingNextPage,
    refresh: () => q.refetch(),
    loadMore: () => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); },
    loadingMore: q.isFetchingNextPage,
  };
}

export const flatten = <T,>(pages?: Page<T>[]): T[] => (pages ?? []).flatMap((p) => p.items);

/** What a list should show right now. */
export type ListState = "loading" | "error" | "empty" | "ready";
export function listState(o: { isLoading: boolean; isError: boolean; count: number }): ListState {
  if (o.isLoading) return "loading";
  if (o.isError && o.count === 0) return "error";
  return o.count === 0 ? "empty" : "ready";
}

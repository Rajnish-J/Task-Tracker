import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { ChatMessageView, ConversationSummary } from "@/lib/ai/chat-types";
import { chatApi } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";

export const CONVERSATIONS_KEY = ["conversations"] as const;
export const conversationKey = (id: string) => ["conversation", id] as const;

export type Conversation = { conversation: { id: string; title: string }; messages: ChatMessageView[]; activeTurnId?: string | null };

// As many as the web's /chats page shows.
export const useConversations = () =>
  useQuery({
    queryKey: CONVERSATIONS_KEY,
    queryFn: async () => (await chatApi<{ conversations: ConversationSummary[] }>("/conversations?limit=500")).conversations,
    staleTime: 0,
  });

export const conversationQuery = (id: string) => ({
  queryKey: conversationKey(id),
  queryFn: () => chatApi<Conversation>(`/conversations/${id}`),
});

export const useConversation = (id: string | null) =>
  useQuery({
    ...conversationQuery(id ?? "new"),
    enabled: !!id,
    staleTime: 0,
    // A reply still being written shows up step by step.
    refetchInterval: (query) => (query.state.data?.activeTurnId ? 2_000 : false),
  });

export function useConversationActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
  const rename = useApiMutation(
    ({ id, title }: { id: string; title: string }) => chatApi(`/conversations/${id}`, { method: "PATCH", body: { title } }),
    {
      onSuccess: (_, { id }) => {
        void queryClient.invalidateQueries({ queryKey: conversationKey(id) });
        return refresh();
      },
    },
  );
  const remove = useApiMutation((id: string) => chatApi(`/conversations/${id}`, { method: "DELETE" }), {
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: conversationKey(id) });
      return refresh();
    },
  });
  return { rename, remove };
}

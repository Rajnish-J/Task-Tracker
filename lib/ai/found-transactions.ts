// The transactions a search found, read from the action's own result for the
// cards, never from what the AI wrote about them (see found-tasks.ts).
import type { ToolCallView } from "@/lib/ai/chat-types";

export type FoundTransaction = {
  id: string;
  // "YYYY-MM-DD"
  date: string;
  kind: string;
  // As shown, for example "₹1,250".
  amount: string;
  description?: string;
  account?: string;
  toAccount?: string;
  category?: string;
  subcategory?: string;
};

export function foundTransactions(call: Pick<ToolCallView, "name" | "state" | "result">) {
  if (call.name !== "find_transactions" || call.state !== "ok" || !call.result) return null;
  try {
    const { total, transactions } = JSON.parse(call.result) as {
      total: number;
      transactions: FoundTransaction[];
    };
    return Array.isArray(transactions) && transactions.length ? { total, transactions } : null;
  } catch {
    return null;
  }
}

// The list, on the day the transaction is on.
export const transactionPath = ({ date }: FoundTransaction) =>
  `/finance/transactions?from=${date}&to=${date}`;

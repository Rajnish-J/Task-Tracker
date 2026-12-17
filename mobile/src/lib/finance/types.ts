// Response shapes of the /api/v1/finance routes (mirrors the route handlers).
import type { CategoryKind } from "@/lib/finance/constants";

export type SetupCategory = { key: string; kind: CategoryKind; name: string; icon: string; subcategories: string[] };

export type SetupStatus = {
  setupComplete: boolean;
  defaultAccountId: string | null;
  accountCount: number;
  categories: SetupCategory[];
};

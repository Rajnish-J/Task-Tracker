// Zod check for the decisions the wizard posts (spec 12). The server treats the
// payload as untrusted: only ids and flags, validated and bounded.

import { z } from "zod";

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import type { ImportDecisions } from "@/lib/finance/import/decisions";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().min(1).max(64);
const rowKey = z.string().min(3).max(120);

export const importDecisionsSchema = z.object({
  options: z.object({
    sheets: z.array(z.string().min(1).max(120)).max(100),
    from: isoDate.nullable(),
    to: isoDate.nullable(),
    defaultAccountId: id.nullable(),
  }),
  categories: z.record(z.string().max(300), z.object({ categoryId: id, subcategoryId: id.nullable() })),
  accounts: z.record(z.string().max(200), z.string().min(1).max(64)),
  include: z.record(rowKey, z.boolean()),
  asIncome: z.array(rowKey).max(FINANCE_LIMITS.importMaxRows),
}) satisfies z.ZodType<ImportDecisions>;

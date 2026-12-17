// Registry of every encrypted column (AND-SEC-02). The backfill, verify and
// security-scan scripts and the cores' helpers all read this one list, so a
// column is protected by adding it here (and a `<name>Enc` column in the schema).
//
// Transition pattern (until AND-SEC-08 drops the plaintext columns):
//   - writes fill both the plaintext and the `Enc` column;
//   - reads prefer `Enc` and fall back to plaintext (see lib/security/field.ts);
//   - db:encrypt:backfill encrypts existing rows, db:encrypt:verify checks them.
export type ColumnKind = "text" | "number" | "json";

/** How a table's rows find their owner. `join` is SQL following `FROM "<table>" t`. */
export type OwnerSpec = {
  join: string;
  typeExpr: string;
  idExpr: string;
};

const userOwned: OwnerSpec = { join: "", typeExpr: `'user'`, idExpr: `t."userId"` };
const projectOwned = (taskAlias: string): OwnerSpec => ({
  join: `JOIN "Project" p ON p."id" = ${taskAlias}."projectId"`,
  typeExpr: `CASE WHEN p."teamId" IS NOT NULL THEN 'team' ELSE 'user' END`,
  idExpr: `COALESCE(p."teamId", p."userId")`,
});

export type ProtectedColumn = {
  table: string; // SQL table name
  plain: string; // plaintext column (dropped in AND-SEC-08)
  enc: string; // encrypted column holding enc1: values
  kind: ColumnKind;
  owner: OwnerSpec;
  /** Also fill a blind-index column (equality lookups) from this plaintext column. */
  blind?: { column: string; from: string };
};

/** The AAD label for a column: pass to encryptField/decryptField as `column`. */
export const aad = (table: string, enc: string) => `${table}.${enc}`;

const col = (
  table: string,
  plain: string,
  kind: ColumnKind,
  owner: OwnerSpec,
  extra: Partial<Pick<ProtectedColumn, "blind">> = {},
): ProtectedColumn => ({ table, plain, enc: `${plain}Enc`, kind, owner, ...extra });

const finance = (table: string, plain: string, kind: ColumnKind, extra = {}) =>
  col(table, plain, kind, userOwned, extra);

export const PROTECTED: readonly ProtectedColumn[] = [
  finance("FinanceTransaction", "amountMinor", "number"),
  finance("FinanceTransaction", "description", "text"),
  finance("FinanceAccount", "openingBalanceMinor", "number"),
  finance("FinanceAccount", "name", "text", { blind: { column: "nameBlind", from: "nameNormalized" } }),
  finance("FinanceBudget", "amountMinor", "number"),
  finance("FinanceRecurringRule", "amountMinor", "number"),
  finance("FinanceRecurringRule", "description", "text"),
  finance("FinanceImportBatch", "fileName", "text"),
  finance("FinanceImportBatch", "errors", "json"),
  col("HealthProfile", "dateOfBirth", "text", userOwned),
  col("HealthProfile", "heightCm", "number", userOwned),
  col("HealthProfile", "currentWeightKg", "number", userOwned),
  col("HealthProfile", "targetWeightKg", "number", userOwned),
  col("BodyMetric", "weightKg", "number", userOwned),
  col("BodyMetric", "bodyFatPct", "number", userOwned),
  col("BodyMetric", "waistCm", "number", userOwned),
  col("BodyMetric", "chestCm", "number", userOwned),
  col("BodyMetric", "hipCm", "number", userOwned),
  col("BodyMetric", "notes", "text", userOwned),
  col("MealLog", "notes", "text", userOwned),
  col("ActivityLog", "notes", "text", userOwned),
  col("Task", "title", "text", projectOwned("t")),
  col("Task", "description", "text", projectOwned("t")),
  col("StoryTask", "title", "text", {
    ...projectOwned("k"),
    join: `JOIN "Task" k ON k."id" = t."taskId" JOIN "Project" p ON p."id" = k."projectId"`,
  }),
  col("Conversation", "title", "text", userOwned),
  col("ChatMessage", "content", "json", {
    join: `JOIN "Conversation" c ON c."id" = t."conversationId"`,
    typeExpr: `'user'`,
    idExpr: `c."userId"`,
  }),
  col("ChatMessage", "text", "text", {
    join: `JOIN "Conversation" c ON c."id" = t."conversationId"`,
    typeExpr: `'user'`,
    idExpr: `c."userId"`,
  }),
];

/** Scan list for db:security:verify: every encrypted column. */
export const PROTECTED_COLUMNS = PROTECTED.map((c) => ({ table: c.table, column: c.enc }));


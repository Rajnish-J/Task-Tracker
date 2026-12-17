import { describe, expect, it } from "vitest";

import { cutoverStatements } from "../cutover";
import { PROTECTED } from "../protected-columns";

describe("cutoverStatements", () => {
  const statements = cutoverStatements();

  it("drops the plaintext of every protected column, and only plaintext", () => {
    for (const c of PROTECTED) {
      expect(statements).toContain(`ALTER TABLE "${c.table}" DROP COLUMN IF EXISTS "${c.plain}";`);
      expect(statements.join("\n")).not.toContain(`"${c.enc}"`);
    }
  });

  it("also drops the guessable lookup columns the blind indexes replace", () => {
    expect(statements).toContain('ALTER TABLE "FinanceAccount" DROP COLUMN IF EXISTS "nameNormalized";');
    expect(statements).toContain('ALTER TABLE "FinanceTransaction" DROP COLUMN IF EXISTS "importFingerprint";');
  });
});

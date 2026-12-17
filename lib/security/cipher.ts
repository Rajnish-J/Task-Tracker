// Column-aware wrapper over OwnerCipher for the dual-column transition
// (AND-SEC-02..06). Call sites name the PLAINTEXT column; the encrypted one is
// `<plain>Enc` by convention (see protected-columns.ts).
//   seal*  : value -> enc1 string for the Enc column (null/undefined -> null)
//   open*  : prefer the Enc value, else the plaintext column's value
import { ownerCipher, type Owner } from "./crypto";
import { aad } from "./protected-columns";

export type FieldCipher = {
  text(table: string, plain: string, v: string | null | undefined): string | null;
  number(table: string, plain: string, v: number | null | undefined): string | null;
  json(table: string, plain: string, v: unknown): string | null;
  blind(table: string, column: string, v: string | null | undefined): string | null;
  openText(table: string, plain: string, enc: string | null | undefined, fallback: string | null): string | null;
  openNumber(table: string, plain: string, enc: string | null | undefined, fallback: number | string | bigint | null): number | null;
  openJson<T>(table: string, plain: string, enc: string | null | undefined, fallback: T | null): T | null;
};

export function fieldCipher(c: Awaited<ReturnType<typeof ownerCipher>>): FieldCipher {
  const label = (table: string, plain: string) => aad(table, `${plain}Enc`);
  return {
    text: (t, p, v) => (v == null ? null : c.encrypt(label(t, p), v)),
    number(t, p, v) {
      if (v == null) return null;
      if (!Number.isFinite(v)) throw new Error("Cannot encrypt a non-finite number");
      return c.encrypt(label(t, p), String(v));
    },
    json: (t, p, v) => (v == null ? null : c.encrypt(label(t, p), JSON.stringify(v))),
    blind: (t, col, v) => (v == null ? null : c.blind(aad(t, col), v)),
    openText: (t, p, enc, fb) => (enc ? c.decrypt(label(t, p), enc) : fb),
    openNumber(t, p, enc, fb) {
      if (enc) return Number(c.decrypt(label(t, p), enc));
      return fb == null ? null : Number(fb);
    },
    openJson: (t, p, enc, fb) => (enc ? (JSON.parse(c.decrypt(label(t, p), enc)) as never) : fb),
  };
}

export async function userCipher(userId: string) {
  return fieldCipher(await ownerCipher({ type: "user", id: userId }));
}

export async function ownerFieldCipher(owner: Owner) {
  return fieldCipher(await ownerCipher(owner));
}

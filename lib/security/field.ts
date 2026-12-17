// Helpers the cores use for the dual-column transition (AND-SEC-02).
//   seal*  : value -> `enc1:` string for the `Enc` column (null stays null)
//   open*  : prefer the `Enc` value, fall back to the plaintext column
import {
  blindIndex,
  decryptField,
  decryptNumber,
  encryptField,
  encryptNumber,
  type Owner,
} from "./crypto";
import { aad } from "./protected-columns";

export const sealText = async (o: Owner, table: string, enc: string, v: string | null | undefined) =>
  v == null ? null : encryptField(o, aad(table, enc), v);

export const sealNumber = async (o: Owner, table: string, enc: string, v: number | null | undefined) =>
  v == null ? null : encryptNumber(o, aad(table, enc), v);

export const sealJson = async (o: Owner, table: string, enc: string, v: unknown) =>
  v == null ? null : encryptField(o, aad(table, enc), JSON.stringify(v));

export const sealBlind = async (o: Owner, table: string, column: string, v: string | null | undefined) =>
  v == null ? null : blindIndex(o, aad(table, column), v);

export async function openText(
  o: Owner, table: string, enc: string, encValue: string | null | undefined, plain: string | null,
): Promise<string | null> {
  return encValue ? decryptField(o, aad(table, enc), encValue) : plain;
}

export async function openNumber(
  o: Owner, table: string, enc: string, encValue: string | null | undefined, plain: number | null,
): Promise<number | null> {
  return encValue ? decryptNumber(o, aad(table, enc), encValue) : plain;
}

export async function openJson<T>(
  o: Owner, table: string, enc: string, encValue: string | null | undefined, plain: T | null,
): Promise<T | null> {
  return encValue ? (JSON.parse(await decryptField(o, aad(table, enc), encValue)) as T) : plain;
}

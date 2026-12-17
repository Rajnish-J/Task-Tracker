// Health rows come back from the loaders with their sealed `*Enc` columns still
// attached. The app only needs the opened plain fields, so drop the ciphertext.
export function withoutSealed<T extends object>(row: T): Omit<T, `${string}Enc`>;
export function withoutSealed<T extends object>(row: T | null): Omit<T, `${string}Enc`> | null;
export function withoutSealed<T extends object>(row: T | null) {
  if (!row) return null;
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.endsWith("Enc")));
}

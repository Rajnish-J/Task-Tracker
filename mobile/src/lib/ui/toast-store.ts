export type ToastInput = {
  message: string;
  /** Shown as a button; `run` calls the server with the undo token from the delete response. */
  undo?: { label?: string; run: () => Promise<unknown> };
  tone?: "default" | "error";
  durationMs?: number;
};
export type Toast = ToastInput & { id: number };

export const UNDO_EXPIRED_MESSAGE = "It's too late to undo that.";
export const DEFAULT_TOAST_MS = 6000;

/** Plain queue (one toast at a time) so it can be tested without React. */
export function createToastQueue(onChange: (current: Toast | null) => void) {
  let nextId = 1;
  let queue: Toast[] = [];
  let current: Toast | null = null;
  const emit = () => onChange(current);
  const advance = () => { current = queue.shift() ?? null; emit(); };
  return {
    show(input: ToastInput) {
      const t = { ...input, id: nextId++ };
      if (current) queue.push(t); else { current = t; emit(); }
      return t.id;
    },
    dismiss(id?: number) {
      if (id !== undefined && current?.id !== id) { queue = queue.filter((t) => t.id !== id); return; }
      advance();
    },
    clear() { queue = []; current = null; emit(); },
  };
}

/** Runs an undo; returns an error message to toast, or null on success. */
export async function runUndo(run: () => Promise<unknown>): Promise<string | null> {
  try { await run(); return null; } catch (e) {
    const code = (e as { code?: string })?.code;
    return code === "undo_expired" ? UNDO_EXPIRED_MESSAGE : ((e as Error)?.message ?? "Couldn't undo that.");
  }
}

// One log line per reply saying where its time went (CHAT-SPEED-01). Times are
// milliseconds from the moment the request arrived. It holds no message text,
// titles or arguments: only ids, tool names and numbers.

export type TimingMark = "auth" | "load" | "firstEvent" | "firstWord";

export function createReplyTiming(trips: () => number, now: () => number = Date.now) {
  const started = now();
  const marks: Partial<Record<TimingMark, number>> = {};
  const actions: { name: string; atMs: number; ms: number }[] = [];

  return {
    // Only the first time counts.
    mark(mark: TimingMark) {
      marks[mark] ??= now() - started;
    },
    // Called as an action ends.
    action(name: string, ms: number) {
      actions.push({ name, atMs: now() - started - ms, ms });
    },
    line(about: { turnId: string; model: string; status: string }) {
      return JSON.stringify({
        event: "chat_reply",
        ...about,
        authMs: marks.auth ?? null,
        loadMs: marks.load ?? null,
        firstEventMs: marks.firstEvent ?? null,
        firstWordMs: marks.firstWord ?? null,
        actions,
        totalMs: now() - started,
        queries: trips(),
      });
    },
  };
}

export type ReplyTiming = ReturnType<typeof createReplyTiming>;

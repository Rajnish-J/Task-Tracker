// One log line per reply saying where its time went (CHAT-SPEED-01). Times are
// milliseconds from the moment the request arrived. It holds no message text,
// titles or arguments: only ids, tool names and numbers. The same numbers are
// kept on the turn, for `npm run chat:timings`.

export type TimingMark = "auth" | "load" | "firstEvent" | "firstWord";

export type ReplyTimes = {
  region: string | null;
  authMs: number | null;
  loadMs: number | null;
  firstEventMs: number | null;
  firstWordMs: number | null;
  // Spent waiting for a busy AI.
  waitMs: number;
  actions: { name: string; atMs: number; ms: number }[];
  totalMs: number;
  queries: number;
};

export function createReplyTiming(trips: () => number, now: () => number = Date.now) {
  const started = now();
  const marks: Partial<Record<TimingMark, number>> = {};
  const actions: ReplyTimes["actions"] = [];
  let waitMs = 0;
  let waitingSince: number | null = null;
  const waited = () => {
    if (waitingSince !== null) waitMs += now() - waitingSince;
    waitingSince = null;
  };
  const times = (): ReplyTimes => {
    // A reply can end, or be stopped, during a wait.
    waited();
    return {
      region: process.env.VERCEL_REGION ?? null,
      authMs: marks.auth ?? null,
      loadMs: marks.load ?? null,
      firstEventMs: marks.firstEvent ?? null,
      firstWordMs: marks.firstWord ?? null,
      waitMs,
      actions,
      totalMs: now() - started,
      queries: trips(),
    };
  };

  return {
    // Only the first time counts.
    mark(mark: TimingMark) {
      marks[mark] ??= now() - started;
    },
    // Called as an action ends.
    action(name: string, ms: number) {
      actions.push({ name, atMs: now() - started - ms, ms });
    },
    waiting() {
      waitingSince ??= now();
    },
    waited,
    times,
    line(about: { turnId: string; model: string; status: string }) {
      return JSON.stringify({ event: "chat_reply", ...about, ...times() });
    },
  };
}

export type ReplyTiming = ReturnType<typeof createReplyTiming>;

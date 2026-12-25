// Watches for a Stop request (CHAT-TURN-05). The request arrives on another
// connection, possibly on another server, so it is read from the database.
export function watchStop(
  isRequested: () => Promise<boolean>,
  abort: AbortController,
  everyMs = 1_000,
) {
  let ended = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // True once the reply has to end. A read that fails is tried again later.
  const check = async () => {
    if (!abort.signal.aborted && (await isRequested().catch(() => false))) abort.abort();
    return abort.signal.aborted;
  };

  const schedule = () => {
    timer = setTimeout(async () => {
      if (!(await check()) && !ended) schedule();
    }, everyMs);
  };
  schedule();

  return {
    check,
    end() {
      ended = true;
      clearTimeout(timer);
    },
  };
}

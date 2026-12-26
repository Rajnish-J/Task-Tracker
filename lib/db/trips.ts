import { AsyncLocalStorage } from "node:async_hooks";

// Counts the database trips made while handling one request (CHAT-SPEED-01).

const counter = new AsyncLocalStorage<{ trips: number }>();

// Runs `run` with a fresh count; `trips()` reads it at any time.
export function countTrips<T>(run: (trips: () => number) => T): T {
  const box = { trips: 0 };
  return counter.run(box, () => run(() => box.trips));
}

export function addTrip() {
  const box = counter.getStore();
  if (box) box.trips += 1;
}

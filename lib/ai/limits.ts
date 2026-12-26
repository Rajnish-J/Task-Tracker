// Room for a pasted block of notes (a spec, a list of tickets) rather than a
// single typed sentence — the model has a 131K context window. Shared by the
// chat route and the composer.
export const MAX_MESSAGE_CHARS = 20_000;

// The composer starts showing a character count here.
export const MESSAGE_COUNT_FROM = 18_000;

// How much of an action's result the screen gets. The details of an action are
// rarely opened, but the tasks a search found are drawn as cards, so that list
// arrives whole (lib/ai/tools.ts keeps it under 5,600 characters).
export const resultLimit = (tool: string) => (tool === "find_tasks" ? 6_000 : 2_000);

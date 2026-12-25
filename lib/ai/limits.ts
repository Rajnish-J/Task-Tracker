// Room for a pasted block of notes (a spec, a list of tickets) rather than a
// single typed sentence — the model has a 131K context window. Shared by the
// chat route and the composer.
export const MAX_MESSAGE_CHARS = 20_000;

// The composer starts showing a character count here.
export const MESSAGE_COUNT_FROM = 18_000;

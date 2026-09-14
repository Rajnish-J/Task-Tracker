// Conversation titles are derived from the first user message. The old
// behaviour was a raw `message.slice(0, 60)`, which turns a pasted block of
// notes into an unreadable title (mid-word, markdown syntax and all) — and the
// sidebar now shows these, so they have to read well.
//
// Deliberately local: an extra model call would be better at this, but it would
// spend from the same tokens-per-minute budget that already throttles the
// assistant, to name something the user can rename in two clicks.

const MAX_TITLE_CHARS = 50;

// Leading list markers, headings, blockquotes and numbering: "- ", "* ", "#",
// "> ", "1. ", "2) ".
const LEADING_MARKUP = /^\s*(?:[-*+>]+\s*|#{1,6}\s*|\d+[.)]\s+)+/;

export function deriveConversationTitle(message: string): string {
  const firstLine = message
    .split("\n")
    .map((line) => line.replace(LEADING_MARKUP, "").trim())
    // Skip lines that were only markup (a bare "---" or "#").
    .find((line) => /[\p{L}\p{N}]/u.test(line));

  if (!firstLine) return "New chat";

  const cleaned = firstLine
    .replace(/[`*_~]/g, "") // inline emphasis and code fences
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "New chat";
  if (cleaned.length <= MAX_TITLE_CHARS) return cleaned;

  // Cut at a word boundary rather than mid-word, but never lose more than the
  // last word or so — fall back to a hard cut for long unbroken strings (URLs).
  const clipped = cleaned.slice(0, MAX_TITLE_CHARS);
  const lastSpace = clipped.lastIndexOf(" ");
  const base = lastSpace > MAX_TITLE_CHARS * 0.6 ? clipped.slice(0, lastSpace) : clipped;
  return `${base.replace(/[,;:.\-–—]+$/, "")}…`;
}

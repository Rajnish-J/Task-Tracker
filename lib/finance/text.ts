// Text helpers for finance names. FinanceAccount.nameNormalized,
// FinanceCategory.nameNormalized and the FinanceCategoryMapping source keys
// back unique indexes, so every writer (forms, the default seed, the importer)
// must derive them here.

// Emoji and the invisible characters that glue them together: pictographs,
// skin-tone modifiers, regional-indicator flags, variation selectors, ZWJ and
// keycap combiners.
const EMOJI =
  /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

// Lowercase, strip emoji, trim and collapse whitespace, so a name and the same
// name with an emoji prefix share one key: "🍜 Food" -> "food",
// "  Taxi /  Auto " -> "taxi / auto". Punctuation is kept.
export function normalizeFinanceName(value: string): string {
  return value
    .normalize("NFC")
    .replace(EMOJI, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

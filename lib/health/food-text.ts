// Text helpers for the food catalog. FoodItem.nameNormalized backs the global
// dedupe index and FoodItem.searchText backs the trigram search index, so every
// writer (seed script, importer, custom-food form) must derive them here.

// Lowercase, trim, turn punctuation into spaces and collapse whitespace:
// "  Paneer   Tikka (Restaurant) " -> "paneer tikka restaurant".
// Latin accents are dropped ("Café" -> "cafe"); other scripts keep their
// combining marks (\p{M}), so Devanagari vowel signs survive: "दाल" stays "दाल".
export function normalizeFoodName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// "1 piece (40 g)" → "1 piece", for the piece label of a food whose first
// serving it is: the piece size is shown next to the label anyway. Labels that
// are only an amount ("100 g") are kept as they are.
export function pieceLabel(label: string): string {
  const stripped = label.replace(/\s*\(\s*\d+(?:\.\d+)?\s*(?:g|gm|gms|grams?|ml)\s*\)\s*$/i, "").trim();
  return stripped === "" ? label : stripped;
}

// Name + brand + aliases, normalized and de-duplicated, space-separated.
export function buildFoodSearchText(
  name: string,
  brand?: string | null,
  aliases: readonly string[] = [],
): string {
  const parts = [name, brand ?? "", ...aliases]
    .map(normalizeFoodName)
    .filter((part) => part.length > 0);
  return Array.from(new Set(parts)).join(" ");
}

// A small RFC 4180 CSV reader for the food importer. Pure: no Node or browser
// APIs, so it runs in server actions, scripts and tests alike.
//
// Handles quoted fields (with commas, newlines and "" escapes), CRLF/LF/CR line
// endings, a leading BOM and blank lines. The delimiter is detected from the
// header line (comma, semicolon or tab), since spreadsheet exports in some
// locales use ";". Records whose fields are all blank (",,,," rows that
// spreadsheets leave behind) are dropped like blank lines.

export type CsvRecord = {
  // 1-based line number where the record starts, for error messages.
  line: number;
  fields: string[];
};

export type CsvParseResult = {
  delimiter: string;
  records: CsvRecord[];
  // Set when the input ends inside a quoted field.
  error: { line: number; message: string } | null;
};

const DELIMITERS = [",", ";", "\t"] as const;

// Counts each candidate delimiter outside quotes on the first line and picks
// the most frequent; ties and no-delimiter lines fall back to a comma.
export function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (char === "\n" || char === "\r")) break;
    else if (!inQuotes && counts.has(char)) counts.set(char, counts.get(char)! + 1);
  }
  let best = ",";
  for (const delimiter of DELIMITERS) {
    if (counts.get(delimiter)! > counts.get(best)!) best = delimiter;
  }
  return best;
}

export function parseCsv(input: string, delimiter?: string): CsvParseResult {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const sep = delimiter ?? detectDelimiter(text);
  const records: CsvRecord[] = [];

  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  const endField = () => {
    fields.push(field);
    field = "";
  };
  const endRecord = () => {
    endField();
    if (fields.some((value) => value.trim() !== "")) records.push({ line: recordLine, fields });
    fields = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n" || (char === "\r" && text[i + 1] !== "\n")) line++;
        field += char;
      }
      continue;
    }

    if (char === '"' && field.trim() === "") {
      // An opening quote, possibly after stray spaces: drop the spaces.
      field = "";
      inQuotes = true;
    } else if (char === sep) {
      endField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRecord();
      line++;
      recordLine = line;
    } else {
      // A quote inside an unquoted field is kept literally (lenient).
      field += char;
    }
  }

  if (inQuotes) {
    return {
      delimiter: sep,
      records,
      error: { line: recordLine, message: `A quoted value starting on line ${recordLine} is never closed.` },
    };
  }
  // Last record without a trailing newline.
  if (field !== "" || fields.length > 0) endRecord();

  return { delimiter: sep, records, error: null };
}

// Typed failures for the Excel importer (spec 12). The message is written for
// the person who uploaded the file, so an action can show it as it is.

export type ImportErrorCode =
  | "too_large"
  | "not_xlsx"
  | "encrypted"
  | "corrupt"
  | "too_many_rows"
  | "too_many_sheets"
  | "unsupported_format";

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

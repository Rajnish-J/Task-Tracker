import { describe, expect, it } from "vitest";

import { detectDelimiter, parseCsv } from "../csv";

const fields = (input: string) => parseCsv(input).records.map((record) => record.fields);

describe("parseCsv", () => {
  it("splits plain rows", () => {
    expect(fields("a,b,c\n1,2,3\n")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("keeps quoted commas, newlines and escaped quotes", () => {
    expect(fields('name,notes\n"Roti, whole wheat","say ""hi""\nthere"\n')).toEqual([
      ["name", "notes"],
      ["Roti, whole wheat", 'say "hi"\nthere'],
    ]);
  });

  it("handles CRLF, CR and a missing final newline", () => {
    expect(fields("a,b\r\n1,2\r3,4")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  it("strips a BOM and skips blank and all-empty lines", () => {
    const result = parseCsv("﻿a,b\n\n1,2\n,,\n   \n3,4\n");
    expect(result.records.map((record) => record.fields)).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  it("reports the starting line of each record", () => {
    const result = parseCsv('a,b\n"multi\nline",x\n\nlast,y\n');
    expect(result.records.map((record) => record.line)).toEqual([1, 2, 5]);
  });

  it("keeps empty trailing fields", () => {
    expect(fields("a,b,c\n1,,\n")).toEqual([
      ["a", "b", "c"],
      ["1", "", ""],
    ]);
  });

  it("flags an unterminated quote", () => {
    const result = parseCsv('a,b\n"open,1\n');
    expect(result.error?.line).toBe(2);
  });
});

describe("detectDelimiter", () => {
  it("picks the most frequent delimiter on the header line", () => {
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
    expect(detectDelimiter('"a,b";c;d')).toBe(";");
    expect(detectDelimiter("name")).toBe(",");
  });

  it("parses semicolon files end to end", () => {
    expect(fields("name;calories\nIdli;132\n")).toEqual([
      ["name", "calories"],
      ["Idli", "132"],
    ]);
  });
});

import { describe, expect, it } from "vitest";

import { parseBlocks, parseInline } from "@/lib/ai/markdown";

const kinds = (text: string) => parseInline(text).map((part) => part.kind);

describe("inline formatting", () => {
  it("reads italic, strike and line breaks", () => {
    expect(parseInline("*soon* and _now_, ~~never~~<br>next<br/>last")).toEqual([
      { kind: "italic", text: "soon" },
      { kind: "text", text: " and " },
      { kind: "italic", text: "now" },
      { kind: "text", text: ", " },
      { kind: "strike", text: "never" },
      { kind: "break" },
      { kind: "text", text: "next" },
      { kind: "break" },
      { kind: "text", text: "last" },
    ]);
  });

  it("leaves names, sums and code alone", () => {
    for (const plain of ["my_file_name", "2*3*4", "a * b * c", "**unfinished", "*unfinished", "~~unfinished"]) {
      expect(parseInline(plain)).toEqual([{ kind: "text", text: plain }]);
    }
    expect(parseInline("`*raw*`")).toEqual([{ kind: "code", text: "*raw*" }]);
    expect(kinds("https://a.co/my_file_name")).toEqual(["link"]);
  });

  it("never treats other HTML as anything but text", () => {
    const html = "<img src=x onerror=alert(1)><script>x</script>";
    expect(parseInline(html)).toEqual([{ kind: "text", text: html }]);
  });
});

describe("blocks", () => {
  it("reads code blocks and dividers", () => {
    expect(parseBlocks("Run:\n```sh\nnpm  test\n# not a heading\n```\n---\nDone")).toEqual([
      { kind: "paragraph", lines: ["Run:"] },
      { kind: "code", text: "npm  test\n# not a heading" },
      { kind: "divider" },
      { kind: "paragraph", lines: ["Done"] },
    ]);
  });

  it("keeps numbering through sub-points, indented or not", () => {
    const item = (text: string, children: unknown[] = []) => ({ text, children });
    const bullets = (...texts: string[]) => ({
      kind: "list",
      ordered: false,
      start: 1,
      items: texts.map((text) => item(text)),
    });
    expect(parseBlocks("1. One\n   - a\n   - b\n2. Two\n\n3. Three")).toEqual([
      {
        kind: "list",
        ordered: true,
        start: 1,
        items: [item("One", [bullets("a", "b")]), item("Two"), item("Three")],
      },
    ]);
    expect(parseBlocks("1. One\n- a\n2. Two").map((b) => (b.kind === "list" ? b.start : 0))).toEqual([1, 1, 2]);
  });

  it("goes back out of nested lists", () => {
    const [list] = parseBlocks("- a\n  - b\n    - c\n  - d\n- e");
    expect(JSON.stringify(list).match(/"text":"\w"/g)).toHaveLength(5);
    expect(list.kind === "list" && list.items.map((entry) => entry.text)).toEqual(["a", "e"]);
  });

  it("still tells tables and bullets from dividers", () => {
    expect(parseBlocks("| a | b |\n|---|---|\n| 1<br>2 | 3 |").map((b) => b.kind)).toEqual(["table"]);
    expect(parseBlocks("- one\n* two").map((b) => b.kind)).toEqual(["list"]);
  });

  it("copes with every half-finished state while streaming", () => {
    const text = "# Hi\n1. *One*\n   - ~~a~~\n\n```js\nlet a = 1;\n```\n---\n| a | b |\n|---|---|\n| 1 | 2 |\n> q";
    for (let length = 0; length <= text.length; length += 1) {
      for (const block of parseBlocks(text.slice(0, length))) {
        if (block.kind === "paragraph") block.lines.forEach(parseInline);
      }
    }
    expect(parseBlocks("```js\nlet a")).toEqual([{ kind: "code", text: "let a" }]);
  });
});

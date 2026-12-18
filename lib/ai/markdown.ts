// The parsing half of the chat's small markdown renderer, shared by the web
// (components/chat/markdown.tsx) and the Android app. It covers what the
// assistant writes: bold, inline code, links, lists, headings, quotes, tables.

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|\/)[^\s)]+\)|https?:\/\/[^\s<>)]+)/g;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    if (match.index > lastIndex) parts.push({ kind: "text", text: text.slice(lastIndex, match.index) });
    const token = match[0];

    if (token.startsWith("**")) {
      parts.push({ kind: "bold", text: token.slice(2, -2) });
    } else if (token.startsWith("`")) {
      parts.push({ kind: "code", text: token.slice(1, -1) });
    } else if (token.startsWith("[")) {
      const split = token.indexOf("](");
      parts.push({ kind: "link", text: token.slice(1, split), href: token.slice(split + 2, -1) });
    } else {
      // A bare URL often ends a sentence; keep the punctuation outside the link.
      const trailing = token.match(/[.,;:!?]+$/)?.[0] ?? "";
      const href = trailing ? token.slice(0, -trailing.length) : token;
      parts.push({ kind: "link", text: href, href });
      if (trailing) parts.push({ kind: "text", text: trailing });
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) parts.push({ kind: "text", text: text.slice(lastIndex) });
  return parts;
}

export type Align = "left" | "center" | "right";

export type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; header: string[]; align: Align[]; rows: string[][] }
  | { kind: "quote"; lines: string[] };

// "| a | b |" -> ["a", "b"]. Tolerant of a missing leading/trailing pipe, which
// models sometimes drop on the header row.
function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((cell) => cell.trim());
}

const SEPARATOR_CELL = /^:?-{1,}:?$/;

function parseAlignRow(line: string): Align[] | null {
  const cells = splitTableRow(line);
  if (cells.length === 0 || !cells.every((cell) => SEPARATOR_CELL.test(cell))) return null;
  return cells.map((cell): Align => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  });
}

function looksLikeTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes("|") && trimmed.length > 0;
}

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split("\n").map((line) => line.trimEnd());

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quote = /^\s*>\s?(.*)$/.exec(line);
    // A table needs its header row followed by a "|---|---|" alignment row —
    // that second line is what tells a pipe-delimited paragraph apart from an
    // actual table, so it takes a one-line lookahead.
    const align = looksLikeTableRow(line) && i + 1 < lines.length ? parseAlignRow(lines[i + 1]) : null;
    const last = blocks[blocks.length - 1];

    if (align) {
      const header = splitTableRow(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && looksLikeTableRow(lines[j])) {
        rows.push(splitTableRow(lines[j]));
        j += 1;
      }
      blocks.push({ kind: "table", header, align, rows });
      i = j;
      continue;
    }

    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
    } else if (quote) {
      if (last?.kind === "quote") last.lines.push(quote[1]);
      else blocks.push({ kind: "quote", lines: [quote[1]] });
    } else if (bullet || ordered) {
      const item = (bullet ?? ordered)![1];
      const isOrdered = Boolean(ordered);
      if (last?.kind === "list" && last.ordered === isOrdered) last.items.push(item);
      else blocks.push({ kind: "list", ordered: isOrdered, items: [item] });
    } else if (!line.trim()) {
      // A blank line closes whatever block was open.
      if (last?.kind === "paragraph" && last.lines.length) blocks.push({ kind: "paragraph", lines: [] });
    } else if (last?.kind === "paragraph") {
      last.lines.push(line);
    } else {
      blocks.push({ kind: "paragraph", lines: [line] });
    }

    i += 1;
  }

  return blocks.filter((block) => block.kind !== "paragraph" || block.lines.length > 0);
}

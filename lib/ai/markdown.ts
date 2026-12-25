// The parsing half of the chat's small markdown renderer, shared by the web
// (components/chat/markdown.tsx) and the Android app. It covers what the
// assistant writes: bold, italic, strike, code, links, lists, headings, quotes,
// tables and dividers. HTML is never interpreted: it stays as the text it is,
// except <br>, which is a line break.

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "strike"; text: string }
  | { kind: "break" }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

const INLINE_PATTERN =
  /(`[^`]+`|<br\s*\/?>|\*\*[^*]+\*\*|~~[^~]+~~|\[[^\]]+\]\((?:https?:\/\/|\/)[^\s)]+\)|https?:\/\/[^\s<>)]+|\*[^\s*](?:[^*\n]*[^\s*])?\*|_[^\s_](?:[^_\n]*[^\s_])?_)/gi;

const isWord = (char: string | undefined) => Boolean(char && /[\p{L}\p{N}_*]/u.test(char));

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const single = /^(\*[^*]|_)/.test(match[0]);
    // snake_case and 2*3*4 are not emphasis.
    if (single && (isWord(text[match.index - 1]) || isWord(text[match.index + match[0].length]))) {
      continue;
    }
    if (match.index > lastIndex) parts.push({ kind: "text", text: text.slice(lastIndex, match.index) });
    const token = match[0];

    if (token.startsWith("**")) {
      parts.push({ kind: "bold", text: token.slice(2, -2) });
    } else if (token.startsWith("~~")) {
      parts.push({ kind: "strike", text: token.slice(2, -2) });
    } else if (single) {
      parts.push({ kind: "italic", text: token.slice(1, -1) });
    } else if (token.startsWith("<")) {
      parts.push({ kind: "break" });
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

// `start` is the number written, so a list that text interrupts carries on.
export type List = { kind: "list"; ordered: boolean; start: number; items: ListItem[] };
export type ListItem = { text: string; children: List[] };

export type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | List
  | { kind: "code"; text: string }
  | { kind: "divider" }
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

const indentOf = (line: string) => /^\s*/.exec(line)![0].replace(/\t/g, "    ").length;

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // The lists the current line could continue, outermost first.
  let open: { list: List; indent: number }[] = [];
  const lines = text.split("\n").map((line) => line.trimEnd());

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      // Without its end, as while it is still being written, it runs to the end.
      const marker = fence[1];
      let end = i + 1;
      while (end < lines.length && !lines[end].trim().startsWith(marker)) end += 1;
      blocks.push({ kind: "code", text: lines.slice(i + 1, end).join("\n") });
      open = [];
      i = end + 1;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: "divider" });
      open = [];
      i += 1;
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const ordered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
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
      const item: ListItem = { text: bullet ? bullet[1] : ordered![2], children: [] };
      const isOrdered = Boolean(ordered);
      const indent = indentOf(line);
      if (last?.kind !== "list") open = [];
      // Less indented than a list means that list is over.
      while (open.length > 1 && indent < open[open.length - 1].indent) open.pop();
      const current = open[open.length - 1];

      if (current && indent < current.indent + 2 && current.list.ordered === isOrdered) {
        current.list.items.push(item);
      } else {
        const list: List = {
          kind: "list",
          ordered: isOrdered,
          start: ordered ? Number(ordered[1]) : 1,
          items: [item],
        };
        if (current && indent >= current.indent + 2) {
          current.list.items[current.list.items.length - 1].children.push(list);
          open.push({ list, indent });
        } else if (open.length > 1) {
          open.pop();
          const parent = open[open.length - 1].list;
          parent.items[parent.items.length - 1].children.push(list);
          open.push({ list, indent });
        } else {
          blocks.push(list);
          open = [{ list, indent }];
        }
      }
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

"use client";

import * as React from "react";

// A deliberately small markdown renderer for assistant replies. The project has
// no markdown dependency and does not need one: the assistant writes short
// answers about boards — bold, inline code, links, bullet/numbered lists,
// occasional headings, and (asked for "what's due" / "list my tasks" style
// questions) GFM-style tables — and this covers exactly that.

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|\/)[^\s)]+\)|https?:\/\/[^\s<>)]+)/g;

function Anchor({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium underline underline-offset-2 hover:text-foreground"
    >
      {children}
    </a>
  );
}

function formatInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  INLINE_PATTERN.lastIndex = 0;

  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];

    if (token.startsWith("**")) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key++} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const split = token.indexOf("](");
      nodes.push(
        <Anchor key={key++} href={token.slice(split + 2, -1)}>
          {token.slice(1, split)}
        </Anchor>,
      );
    } else {
      // A bare URL often ends a sentence; keep the punctuation outside the link.
      const trailing = token.match(/[.,;:!?]+$/)?.[0] ?? "";
      const href = trailing ? token.slice(0, -trailing.length) : token;
      nodes.push(
        <Anchor key={key++} href={href}>
          {href}
        </Anchor>,
      );
      if (trailing) nodes.push(trailing);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

type Align = "left" | "center" | "right";

type Block =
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

function parseBlocks(text: string): Block[] {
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

const ALIGN_CLASS: Record<Align, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = React.useMemo(() => parseBlocks(text), [text]);

  return (
    <div className={className}>
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          return (
            <p key={index} className="mt-3 mb-1 font-semibold first:mt-0">
              {formatInline(block.text)}
            </p>
          );
        }
        if (block.kind === "quote") {
          return (
            <blockquote
              key={index}
              className="my-1.5 border-l-2 border-muted-foreground/30 pl-3 text-muted-foreground"
            >
              {block.lines.map((line, lineIndex) => (
                <p key={lineIndex} className="my-0.5 first:mt-0 last:mb-0">
                  {formatInline(line)}
                </p>
              ))}
            </blockquote>
          );
        }
        if (block.kind === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={index}
              className={
                block.ordered
                  ? "my-1.5 list-decimal space-y-0.5 pl-5 marker:text-muted-foreground"
                  : "my-1.5 list-disc space-y-0.5 pl-5 marker:text-muted-foreground"
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{formatInline(item)}</li>
              ))}
            </ListTag>
          );
        }
        if (block.kind === "table") {
          return (
            <div key={index} className="my-2 overflow-x-auto rounded-md border">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-muted/40">
                    {block.header.map((cell, cellIndex) => (
                      <th
                        key={cellIndex}
                        className={`px-2.5 py-1.5 font-medium ${ALIGN_CLASS[block.align[cellIndex] ?? "left"]}`}
                      >
                        {formatInline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b last:border-0">
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className={`px-2.5 py-1.5 align-top ${ALIGN_CLASS[block.align[cellIndex] ?? "left"]}`}
                        >
                          {formatInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={index} className="my-1.5 first:mt-0 last:mb-0">
            {block.lines.map((line, lineIndex) => (
              <React.Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {formatInline(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

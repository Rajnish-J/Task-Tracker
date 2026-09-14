"use client";

import * as React from "react";

// A deliberately small markdown renderer for assistant replies. The project has
// no markdown dependency and does not need one: the assistant writes short
// answers about boards, so this covers what it actually emits — bold, inline
// code, links, bullet and numbered lists, and the occasional heading.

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

type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list"; ordered: boolean; items: string[] };

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trimEnd();
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];

    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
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
  }

  return blocks.filter((block) => block.kind !== "paragraph" || block.lines.length > 0);
}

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

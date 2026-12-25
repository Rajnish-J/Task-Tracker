"use client";

import * as React from "react";

import { parseBlocks, parseInline, type Align } from "@/lib/ai/markdown";

// A deliberately small markdown renderer for assistant replies. The project has
// no markdown dependency and does not need one: the assistant writes short
// answers about boards — bold, inline code, links, bullet/numbered lists,
// occasional headings, and (asked for "what's due" / "list my tasks" style
// questions) GFM-style tables — and this covers exactly that.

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
  return parseInline(text).map((part, key) => {
    if (part.kind === "bold") return <strong key={key}>{part.text}</strong>;
    if (part.kind === "code") {
      return (
        <code key={key} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {part.text}
        </code>
      );
    }
    if (part.kind === "link") {
      return (
        <Anchor key={key} href={part.href}>
          {part.text}
        </Anchor>
      );
    }
    return part.text;
  });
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
              <table className="w-full border-collapse text-xs wrap-normal">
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

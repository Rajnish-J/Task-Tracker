"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

// A floating glass dock for phones, shared by the task tracker and the health
// module (hidden from md up, where each has its own sidebar).
//
// - It floats over the page instead of reserving a bar, so pages run edge to
//   edge. It slides away while you scroll down (in any scroll region) and
//   comes back when you scroll up, reach the top or change page. It also
//   hides while a text field is focused, so it never sits on the keyboard.
// - Icons magnify under the pointer or a dragging finger, like the macOS
//   Dock: the closest grows most and its neighbours follow. A tapped icon
//   hops once. The active page gets its accent tile and a dot underneath.
// - Reduced motion turns off magnification and the hop.
//
// z-40 keeps it under dialogs and sheets (z-50).

export type DockItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  // Tile classes for the active state, e.g. an accent's soft background.
  activeClassName?: string;
  // A dot on the tile, with this as its spoken meaning ("Over budget").
  badge?: string;
} & ({ href: string; onSelect?: never } | { href?: never; onSelect: () => void });

const BASE_SIZE = 42;
const MAX_SIZE = 58;
// Pointer distance (px) over which an icon still grows.
const RANGE = 96;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(target.type);
}

// Hidden while scrolling down or typing; shown on scroll up, near the top of
// the scrolled region, on focus inside the dock and on every page change.
function useDockVisibility(pathname: string) {
  const [scrolledAway, setScrolledAway] = React.useState(false);
  const [typing, setTyping] = React.useState(false);

  const [shownFor, setShownFor] = React.useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setScrolledAway(false);
  }

  React.useEffect(() => {
    const last = new WeakMap<Element, number>();
    function onScroll(event: Event) {
      const target = event.target === document ? document.scrollingElement : event.target;
      if (!(target instanceof Element)) return;
      const top = target.scrollTop;
      const previous = last.get(target);
      last.set(target, top);
      // The first event only records where the region was; horizontal
      // scrolling (boards, timelines) leaves scrollTop alone.
      if (previous === undefined) return;
      const delta = top - previous;
      if (top < 24) setScrolledAway(false);
      else if (delta > 6) setScrolledAway(true);
      else if (delta < -6) setScrolledAway(false);
    }
    function onFocusIn(event: FocusEvent) {
      setTyping(isTextField(event.target));
    }
    function onFocusOut() {
      setTyping(false);
    }
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return { hidden: scrolledAway || typing, show: () => setScrolledAway(false) };
}

export function FloatingDock({
  items,
  label,
  className,
}: {
  items: DockItem[];
  // Accessible name of the navigation landmark.
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  const { hidden, show } = useDockVisibility(pathname);
  // Per-item tile sizes while the pointer is over the dock; null at rest.
  const [sizes, setSizes] = React.useState<number[] | null>(null);
  const [bouncing, setBouncing] = React.useState<string | null>(null);
  const tiles = React.useRef(new Map<string, HTMLElement>());
  const frame = React.useRef<number | null>(null);

  // One magnification update per animation frame. Each tile's size comes
  // from its distance to the pointer, with a cosine falloff.
  function track(clientX: number | null) {
    if (reducedMotion) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (clientX === null) {
        setSizes(null);
        return;
      }
      setSizes(
        items.map((item) => {
          const element = tiles.current.get(item.key);
          if (!element) return BASE_SIZE;
          const rect = element.getBoundingClientRect();
          const distance = Math.abs(clientX - (rect.left + rect.width / 2));
          if (distance >= RANGE) return BASE_SIZE;
          return BASE_SIZE + (MAX_SIZE - BASE_SIZE) * Math.cos((distance / RANGE) * (Math.PI / 2));
        }),
      );
    });
  }

  React.useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const largest = sizes ? sizes.indexOf(Math.max(...sizes)) : -1;

  return (
    <nav
      aria-label={label}
      className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center md:hidden", className)}
      style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <div
        className={cn(
          // Fill "backwards", not "both": a finished animation that keeps
          // holding opacity makes this wrapper a backdrop root in Chrome, and
          // the glass below would stop blurring the page behind it.
          "pointer-events-auto relative motion-safe:animate-[dock-rise_0.55s_cubic-bezier(0.2,0.9,0.3,1.1)_backwards]",
          "transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none",
          hidden && "pointer-events-none translate-y-[calc(100%+1.5rem)] opacity-0",
        )}
        onFocus={show}
      >
        <ul
          className={cn(
            // The glass: translucent tint, heavy blur and saturation, a hairline
            // border and an inner top highlight, floating on a soft shadow.
            "flex h-[3.75rem] max-w-[calc(100vw-1.5rem)] touch-none items-end gap-1 rounded-[1.6rem] border border-white/50 bg-background/45 px-2 pb-2",
            "shadow-[0_12px_40px_-10px_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.5)] backdrop-blur-2xl backdrop-saturate-150",
            "dark:border-white/10 dark:bg-zinc-900/45 dark:shadow-[0_12px_40px_-10px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.08)]",
          )}
          onPointerMove={(event) => track(event.clientX)}
          onPointerDown={(event) => track(event.clientX)}
          onPointerLeave={() => track(null)}
          onPointerUp={(event) => event.pointerType !== "mouse" && track(null)}
          onPointerCancel={() => track(null)}
        >
          {items.map((item, index) => {
            const size = sizes?.[index] ?? BASE_SIZE;
            const Icon = item.icon;
            const tile = (
              <span
                className={cn(
                  "relative flex size-full items-center justify-center rounded-[30%] border shadow-sm transition-colors",
                  "border-white/60 bg-linear-to-b from-white/80 to-white/35 text-foreground/80",
                  "dark:border-white/10 dark:from-white/15 dark:to-white/5 dark:text-foreground/80",
                  item.active && cn("bg-none text-foreground dark:text-foreground", item.activeClassName),
                  bouncing === item.key && "animate-[dock-bounce_0.6s_ease-out]",
                )}
                onAnimationEnd={() => setBouncing((current) => (current === item.key ? null : current))}
              >
                <Icon className="size-[48%]" strokeWidth={1.9} />
                {item.badge ? (
                  <>
                    <span aria-hidden className="absolute right-[18%] top-[18%] size-2 rounded-full bg-rose-500 ring-2 ring-background dark:bg-rose-400" />
                    <span className="sr-only">{item.badge}</span>
                  </>
                ) : null}
              </span>
            );
            const select = () => {
              if (!reducedMotion) setBouncing(item.key);
            };
            const common = {
              "aria-label": item.label,
              className:
                "group/dock relative block size-full rounded-[30%] outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
            };

            return (
              <li
                key={item.key}
                ref={(element) => {
                  if (element) tiles.current.set(item.key, element);
                  else tiles.current.delete(item.key);
                }}
                className="group/item relative shrink-0 transition-[width,height] duration-150 ease-out motion-reduce:transition-none"
                style={{ width: size, height: size }}
              >
                {/* The label floats above the icon while it's magnified or
                    keyboard-focused, like the Dock's tooltip. */}
                <span
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-full border border-white/50 bg-background/70 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shadow-md backdrop-blur-xl transition-opacity dark:border-white/10 dark:bg-zinc-900/70",
                    index === largest ? "opacity-100" : "opacity-0 group-has-[:focus-visible]/item:opacity-100",
                  )}
                >
                  {item.label}
                </span>
                {item.href ? (
                  <Link href={item.href} aria-current={item.active ? "page" : undefined} onClick={select} {...common}>
                    {tile}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      select();
                      item.onSelect?.();
                    }}
                    aria-pressed={item.active}
                    {...common}
                  >
                    {tile}
                  </button>
                )}
                {item.active ? (
                  <span aria-hidden className="absolute -bottom-[7px] left-1/2 size-1 -translate-x-1/2 rounded-full bg-foreground/70" />
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

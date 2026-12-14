import { cn } from "@/lib/utils";

// Full-strength class strings per module so Tailwind can see them.
const TONES = {
  // Health tracker: emerald / teal.
  health: [
    "bg-emerald-400/20 dark:bg-emerald-500/10",
    "bg-teal-300/20 dark:bg-teal-500/10",
  ],
  // Task tracker: indigo / sky.
  tasks: [
    "bg-indigo-400/15 dark:bg-indigo-500/10",
    "bg-sky-300/15 dark:bg-sky-500/10",
  ],
  // Finance tracker: amber / orange.
  finance: [
    "bg-amber-400/20 dark:bg-amber-500/10",
    "bg-orange-300/20 dark:bg-orange-500/10",
  ],
} as const;

// Soft glow behind the top-left of the page, fixed so it stays put while the
// content scrolls. Each module has its own hue.
export function GlowBackdrop({ tone }: { tone: keyof typeof TONES }) {
  const [primary, secondary] = TONES[tone];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={cn("absolute -left-48 -top-48 size-[40rem] rounded-full blur-3xl", primary)} />
      <div className={cn("absolute -top-24 left-40 size-[28rem] rounded-full blur-3xl", secondary)} />
    </div>
  );
}

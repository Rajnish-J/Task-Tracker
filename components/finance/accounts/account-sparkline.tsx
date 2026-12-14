import { cn } from "@/lib/utils";

// The last few monthly closings as a tiny line. Decorative: the balance and
// net change beside it carry the numbers, so it is hidden from screen readers.
export function AccountSparkline({ values, className }: { values: readonly number[]; className?: string }) {
  if (values.length < 2) return <div aria-hidden className={cn("h-8 w-full", className)} />;
  const width = 100;
  const height = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 2 - ((value - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn("h-8 w-full overflow-visible text-muted-foreground", className)}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

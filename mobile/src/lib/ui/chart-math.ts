export type Point = { label: string; value: number };

/** Round the top of an axis up to a tidy number (1, 2, 2.5, 5 × 10ⁿ). */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const exp = Math.floor(Math.log10(max));
  const f = max / 10 ** exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * 10 ** exp;
}

export const xAt = (i: number, n: number, width: number) => (n <= 1 ? width / 2 : (i / (n - 1)) * width);
export const yAt = (v: number, max: number, height: number) => height - (max <= 0 ? 0 : (Math.max(v, 0) / max) * height);

export function linePath(values: number[], width: number, height: number, max: number): string {
  return values.map((v, i) => `${i ? "L" : "M"}${xAt(i, values.length, width).toFixed(1)},${yAt(v, max, height).toFixed(1)}`).join(" ");
}

export function areaPath(values: number[], width: number, height: number, max: number): string {
  if (!values.length) return "";
  const n = values.length;
  return `${linePath(values, width, height, max)} L${xAt(n - 1, n, width).toFixed(1)},${height} L${xAt(0, n, width).toFixed(1)},${height} Z`;
}

/** Index of the point nearest to a touch x. */
export function nearestIndex(x: number, n: number, width: number): number {
  if (n <= 1) return 0;
  return Math.min(n - 1, Math.max(0, Math.round((x / width) * (n - 1))));
}

/** Index of the bar under a touch x (equal-width slots). */
export function barIndexAt(x: number, n: number, width: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor((x / width) * n)));
}

const polar = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;

/** SVG arc for a ring segment; angles in turns (0–1), starting at 12 o'clock. */
export function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const span = Math.min(Math.max(to - from, 0), 0.9999);
  const a0 = from * 2 * Math.PI - Math.PI / 2;
  const a1 = (from + span) * 2 * Math.PI - Math.PI / 2;
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${span > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

/** Slices as [start, end] turns, proportional to value. */
export function sliceSpans(values: number[]): [number, number][] {
  const total = values.reduce((a, b) => a + Math.max(b, 0), 0);
  let acc = 0;
  return values.map((v) => {
    const start = total ? acc / total : 0;
    acc += Math.max(v, 0);
    return [start, total ? acc / total : 0];
  });
}

/** One-line text for screen readers. */
export function summarize(kind: string, points: Point[], fmt: (n: number) => string = String): string {
  if (!points.length) return `${kind}: no data.`;
  const vals = points.map((p) => p.value);
  const hi = points[vals.indexOf(Math.max(...vals))];
  const lo = points[vals.indexOf(Math.min(...vals))];
  return `${kind}, ${points.length} points from ${points[0].label} to ${points.at(-1)!.label}. Highest ${fmt(hi.value)} on ${hi.label}, lowest ${fmt(lo.value)} on ${lo.label}.`;
}

/** Progress as a clamped 0–1 fraction. */
export const fraction = (value: number, goal: number) => (goal > 0 ? Math.min(Math.max(value / goal, 0), 1) : 0);

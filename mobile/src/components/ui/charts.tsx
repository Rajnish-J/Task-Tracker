import { useState } from "react";
import { PanResponder, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import {
  areaPath, arcPath, barIndexAt, fraction, linePath, nearestIndex, niceMax, sliceSpans, summarize, xAt, yAt, type Point,
} from "~/lib/ui/chart-math";
import { useTheme } from "~/theme/theme";

type Base = { data: Point[]; height?: number; color?: string; format?: (n: number) => string; title: string };

function useChartBox() {
  const [w, setW] = useState(0);
  return { w, onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setW(e.nativeEvent.layout.width) };
}

function Tooltip({ point, format }: { point: Point | null; format: (n: number) => string }) {
  const { colors, font } = useTheme();
  if (!point) return <View style={{ height: 22 }} />;
  return (
    <Text accessibilityLiveRegion="polite" style={{ height: 22, color: colors.foreground, fontFamily: font.medium, fontSize: 13 }}>
      {point.label}: {format(point.value)}
    </Text>
  );
}

/** Shared frame: summary for TalkBack, touch → nearest index, gridlines. */
function Frame({ title, data, format = String, height = 160, pick, render }: Omit<Base, "color"> & {
  pick: (x: number, n: number, w: number) => number; render: (w: number, h: number, max: number, active: number | null) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const { w, onLayout } = useChartBox();
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const touch = (x: number) => data.length && w ? setActive(pick(x, data.length, w)) : undefined;
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => touch(e.nativeEvent.locationX),
    onPanResponderMove: (e) => touch(e.nativeEvent.locationX),
    onPanResponderRelease: () => setActive(null),
    onPanResponderTerminate: () => setActive(null),
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${title}. ${summarize("Chart", data, format)}`}>
      <Tooltip point={active === null ? null : data[active]} format={format} />
      <View onLayout={onLayout} {...pan.panHandlers} style={{ height }}>
        {w > 0 ? (
          <Svg width={w} height={height}>
            {[0, 0.5, 1].map((g) => <Line key={g} x1={0} x2={w} y1={height - g * height} y2={height - g * height} stroke={colors.border} strokeWidth={1} />)}
            {render(w, height, max, active)}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

export function LineChart({ data, color, ...p }: Base) {
  const { colors } = useTheme();
  const c = color ?? colors.chart[2];
  return (
    <Frame data={data} {...p} pick={nearestIndex} render={(w, h, max, active) => (
      <>
        <Path d={linePath(data.map((d) => d.value), w, h, max)} stroke={c} strokeWidth={2} fill="none" />
        {active !== null ? <Circle cx={xAt(active, data.length, w)} cy={yAt(data[active].value, max, h)} r={5} fill={c} /> : null}
      </>
    )} />
  );
}

export function AreaChart({ data, color, ...p }: Base) {
  const { colors } = useTheme();
  const c = color ?? colors.chart[2];
  return (
    <Frame data={data} {...p} pick={nearestIndex} render={(w, h, max, active) => (
      <>
        <Path d={areaPath(data.map((d) => d.value), w, h, max)} fill={c} fillOpacity={0.18} />
        <Path d={linePath(data.map((d) => d.value), w, h, max)} stroke={c} strokeWidth={2} fill="none" />
        {active !== null ? <Circle cx={xAt(active, data.length, w)} cy={yAt(data[active].value, max, h)} r={5} fill={c} /> : null}
      </>
    )} />
  );
}

export function BarChart({ data, color, ...p }: Base) {
  const { colors } = useTheme();
  const c = color ?? colors.chart[2];
  return (
    <Frame data={data} {...p} pick={barIndexAt} render={(w, h, max, active) => {
      const slot = w / Math.max(data.length, 1);
      return data.map((d, i) => {
        const top = yAt(d.value, max, h);
        return <Rect key={d.label + i} x={i * slot + slot * 0.15} width={slot * 0.7} y={top} height={h - top} rx={3} fill={c} opacity={active === null || active === i ? 1 : 0.4} />;
      });
    }} />
  );
}

/** A tiny, non-interactive trend line. */
export function Sparkline({ values, color, width = 80, height = 28, label }: { values: number[]; color?: string; width?: number; height?: number; label: string }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...values);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}, trend of ${values.length} points, latest ${values.at(-1) ?? 0}`}>
      <Svg width={width} height={height}>
        <Path d={linePath(values, width, height - 2, max)} stroke={color ?? colors.chart[2]} strokeWidth={1.5} fill="none" />
      </Svg>
    </View>
  );
}

export function DonutChart({ data, colors: palette, size = 140, thickness = 18, centerLabel, format = String, title }: {
  data: Point[]; colors?: string[]; size?: number; thickness?: number; centerLabel?: string; format?: (n: number) => string; title: string;
}) {
  const { colors, font } = useTheme();
  const [active, setActive] = useState<number | null>(null);
  const pal = palette ?? colors.chart;
  const r = (size - thickness) / 2;
  const spans = sliceSpans(data.map((d) => d.value));
  const shown = active === null ? null : data[active];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${title}. ${data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}`} style={{ alignItems: "center" }}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => setActive((a) => (a === null ? 0 : a + 1 >= data.length ? null : a + 1))}
        style={{ width: size, height: size }}
      >
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.muted} strokeWidth={thickness} fill="none" />
          {spans.map(([a, b], i) => b > a ? (
            <Path key={i} d={arcPath(size / 2, size / 2, r, a, b)} stroke={pal[i % pal.length]} strokeWidth={active === i ? thickness + 4 : thickness} fill="none" />
          ) : null)}
        </Svg>
        <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 16 }}>{shown ? format(shown.value) : centerLabel}</Text>
          {shown ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{shown.label}</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function ProgressRing({ value, goal, size = 96, thickness = 10, color, label, format = String }: {
  value: number; goal: number; size?: number; thickness?: number; color?: string; label: string; format?: (n: number) => string;
}) {
  const { colors, font } = useTheme();
  const f = fraction(value, goal);
  const r = (size - thickness) / 2;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100), text: `${format(value)} of ${format(goal)}` }} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.muted} strokeWidth={thickness} fill="none" />
        {f > 0 ? <Path d={arcPath(size / 2, size / 2, r, 0, f)} stroke={color ?? colors.chart[2]} strokeWidth={thickness} strokeLinecap="round" fill="none" /> : null}
      </Svg>
      <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 15 }}>{Math.round(f * 100)}%</Text>
      </View>
    </View>
  );
}

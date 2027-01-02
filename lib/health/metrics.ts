import {
  Apple,
  Beef,
  Candy,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  GlassWater,
  Leaf,
  MessageCircle,
  Pill,
  Scale,
  Settings,
  Wheat,
  type LucideIcon,
} from "lucide-react";

import type { HealthRange } from "@/lib/health/constants";
import { buildHealthHref } from "@/lib/health/range";

// UI registry for the health module: labels, routes, accents and icons for
// every metric page and every rail/bottom-bar destination. The rail, metric
// tabs, page headers (and, from spec 8, cards and charts) read from here so a
// label or route is declared exactly once.

// ---------------------------------------------------------------------------
// Accents
// ---------------------------------------------------------------------------

export type HealthAccent =
  | "emerald"
  | "amber"
  | "orange"
  | "yellow"
  | "pink"
  | "red"
  | "lime"
  | "teal"
  | "sky"
  | "violet"
  | "indigo"
  | "rose"
  | "slate";

// Full class strings (never built by interpolation) so Tailwind can see them.
//   soft      — filled background + text for an active icon button
//   solid     — solid fill for the rail's accent bar / tab underline
//   text      — icon/text tint
//   border    — hover/focus border for the dashboard's metric cards
export const HEALTH_ACCENT_CLASSES: Record<
  HealthAccent,
  { soft: string; solid: string; text: string; border: string }
> = {
  emerald: {
    soft: "bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400",
    solid: "bg-emerald-500 dark:bg-emerald-400",
    text: "text-emerald-600 dark:text-emerald-400",
    border: "hover:border-emerald-500/40 dark:hover:border-emerald-400/40",
  },
  amber: {
    soft: "bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400",
    solid: "bg-amber-500 dark:bg-amber-400",
    text: "text-amber-600 dark:text-amber-400",
    border: "hover:border-amber-500/40 dark:hover:border-amber-400/40",
  },
  orange: {
    soft: "bg-orange-500/15 text-orange-600 dark:bg-orange-400/15 dark:text-orange-400",
    solid: "bg-orange-500 dark:bg-orange-400",
    text: "text-orange-600 dark:text-orange-400",
    border: "hover:border-orange-500/40 dark:hover:border-orange-400/40",
  },
  yellow: {
    soft: "bg-yellow-500/15 text-yellow-600 dark:bg-yellow-400/15 dark:text-yellow-400",
    solid: "bg-yellow-500 dark:bg-yellow-400",
    text: "text-yellow-600 dark:text-yellow-400",
    border: "hover:border-yellow-500/40 dark:hover:border-yellow-400/40",
  },
  pink: {
    soft: "bg-pink-500/15 text-pink-600 dark:bg-pink-400/15 dark:text-pink-400",
    solid: "bg-pink-500 dark:bg-pink-400",
    text: "text-pink-600 dark:text-pink-400",
    border: "hover:border-pink-500/40 dark:hover:border-pink-400/40",
  },
  red: {
    soft: "bg-red-500/15 text-red-600 dark:bg-red-400/15 dark:text-red-400",
    solid: "bg-red-500 dark:bg-red-400",
    text: "text-red-600 dark:text-red-400",
    border: "hover:border-red-500/40 dark:hover:border-red-400/40",
  },
  lime: {
    soft: "bg-lime-500/15 text-lime-700 dark:bg-lime-400/15 dark:text-lime-400",
    solid: "bg-lime-600 dark:bg-lime-400",
    text: "text-lime-700 dark:text-lime-400",
    border: "hover:border-lime-500/40 dark:hover:border-lime-400/40",
  },
  teal: {
    soft: "bg-teal-500/15 text-teal-600 dark:bg-teal-400/15 dark:text-teal-400",
    solid: "bg-teal-500 dark:bg-teal-400",
    text: "text-teal-600 dark:text-teal-400",
    border: "hover:border-teal-500/40 dark:hover:border-teal-400/40",
  },
  sky: {
    soft: "bg-sky-500/15 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400",
    solid: "bg-sky-500 dark:bg-sky-400",
    text: "text-sky-600 dark:text-sky-400",
    border: "hover:border-sky-500/40 dark:hover:border-sky-400/40",
  },
  violet: {
    soft: "bg-violet-500/15 text-violet-600 dark:bg-violet-400/15 dark:text-violet-400",
    solid: "bg-violet-500 dark:bg-violet-400",
    text: "text-violet-600 dark:text-violet-400",
    border: "hover:border-violet-500/40 dark:hover:border-violet-400/40",
  },
  indigo: {
    soft: "bg-indigo-500/15 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-400",
    solid: "bg-indigo-500 dark:bg-indigo-400",
    text: "text-indigo-600 dark:text-indigo-400",
    border: "hover:border-indigo-500/40 dark:hover:border-indigo-400/40",
  },
  rose: {
    soft: "bg-rose-500/15 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400",
    solid: "bg-rose-500 dark:bg-rose-400",
    text: "text-rose-600 dark:text-rose-400",
    border: "hover:border-rose-500/40 dark:hover:border-rose-400/40",
  },
  slate: {
    soft: "bg-slate-500/15 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300",
    solid: "bg-slate-600 dark:bg-slate-300",
    text: "text-slate-700 dark:text-slate-300",
    border: "hover:border-slate-500/40 dark:hover:border-slate-400/40",
  },
};

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

export type HealthMetricKey =
  | "calories"
  | "carbs"
  | "sugar"
  | "protein"
  | "fat"
  | "fiber"
  | "micros"
  | "water"
  | "steps"
  | "activity"
  | "weight";

export type HealthDomain = "nutrition" | "water" | "activity" | "weight";

// What a metric page's "+ Add" opens (spec 9 HT-ADD-01). See the add
// registry further down.
export type HealthMetricAdd = {
  kind: AddKind;
  preset?: ActivityAddPreset;
  label: string;
};

export type HealthMetricConfig = {
  label: string;
  // Compact label for tabs; falls back to `label`.
  shortLabel?: string;
  description: string;
  href: string;
  domain: HealthDomain;
  accent: HealthAccent;
  icon: LucideIcon;
  add: HealthMetricAdd;
};

const ADD_FOOD: HealthMetricAdd = { kind: "food", label: "Add food" };

export const HEALTH_METRICS = {
  calories: {
    label: "Calories",
    description: "Energy intake against your daily calorie target.",
    href: "/health/calories",
    domain: "nutrition",
    accent: "amber",
    icon: Flame,
    add: ADD_FOOD,
  },
  carbs: {
    label: "Carbs",
    description: "Carbohydrate intake across your meals.",
    href: "/health/carbs",
    domain: "nutrition",
    accent: "yellow",
    icon: Wheat,
    add: ADD_FOOD,
  },
  sugar: {
    label: "Sugar",
    description: "Sugar intake against your daily limit.",
    href: "/health/sugar",
    domain: "nutrition",
    accent: "pink",
    icon: Candy,
    add: ADD_FOOD,
  },
  protein: {
    label: "Protein",
    description: "Protein intake against your daily target.",
    href: "/health/protein",
    domain: "nutrition",
    accent: "red",
    icon: Beef,
    add: ADD_FOOD,
  },
  fat: {
    label: "Fat",
    description: "Total and saturated fat intake.",
    href: "/health/fat",
    domain: "nutrition",
    accent: "orange",
    icon: Droplet,
    add: ADD_FOOD,
  },
  fiber: {
    label: "Fiber",
    description: "Dietary fiber intake against your daily target.",
    href: "/health/fiber",
    domain: "nutrition",
    accent: "lime",
    icon: Leaf,
    add: ADD_FOOD,
  },
  micros: {
    label: "Micronutrients",
    shortLabel: "Micros",
    description: "Vitamins and minerals against recommended daily amounts.",
    href: "/health/micro-nutrients",
    domain: "nutrition",
    accent: "teal",
    icon: Pill,
    add: ADD_FOOD,
  },
  water: {
    label: "Water",
    description: "Hydration against your daily water target.",
    href: "/health/water",
    domain: "water",
    accent: "sky",
    icon: GlassWater,
    add: { kind: "water", label: "Add water" },
  },
  steps: {
    label: "Steps",
    description: "Daily steps against your step target.",
    href: "/health/steps",
    domain: "activity",
    accent: "violet",
    icon: Footprints,
    add: { kind: "activity", preset: "steps", label: "Add steps" },
  },
  activity: {
    label: "Workouts",
    description: "Workouts, duration and calories burned.",
    href: "/health/activity",
    domain: "activity",
    accent: "indigo",
    icon: Dumbbell,
    add: { kind: "activity", preset: "workout", label: "Add workout" },
  },
  weight: {
    label: "Weight",
    description: "Body weight trend towards your target.",
    href: "/health/weight",
    domain: "weight",
    accent: "rose",
    icon: Scale,
    add: { kind: "weight", label: "Add weigh-in" },
  },
} as const satisfies Record<HealthMetricKey, HealthMetricConfig>;

export const NUTRITION_TABS = [
  "calories",
  "carbs",
  "sugar",
  "protein",
  "fat",
  "fiber",
  "micros",
] as const satisfies readonly HealthMetricKey[];

export const ACTIVITY_TABS = ["steps", "activity"] as const satisfies readonly HealthMetricKey[];

export type HealthTabGroup = "nutrition" | "activity";

export const HEALTH_TAB_GROUPS: Record<
  HealthTabGroup,
  { label: string; accent: HealthAccent; keys: readonly HealthMetricKey[] }
> = {
  nutrition: { label: "Nutrition metrics", accent: "amber", keys: NUTRITION_TABS },
  activity: { label: "Activity metrics", accent: "violet", keys: ACTIVITY_TABS },
};

// ---------------------------------------------------------------------------
// Navigation (rail + mobile bottom bar)
// ---------------------------------------------------------------------------

export type HealthNavKey = "dashboard" | "nutrition" | "water" | "activity" | "weight" | "chat" | "settings";

export type HealthNavItem = {
  key: HealthNavKey;
  label: string;
  href: string;
  accent: HealthAccent;
  icon: LucideIcon;
  // Routes that mark this item active. A route matches itself and anything
  // nested under it, except "/health", which only matches exactly.
  routes: readonly string[];
};

const hrefs = (keys: readonly HealthMetricKey[]) => keys.map((key) => HEALTH_METRICS[key].href);

export const HEALTH_NAV_ITEMS: readonly HealthNavItem[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/health",
    accent: "emerald",
    icon: Gauge,
    routes: ["/health"],
  },
  {
    key: "nutrition",
    label: "Nutrition",
    href: HEALTH_METRICS.calories.href,
    accent: "amber",
    icon: Apple,
    routes: hrefs(NUTRITION_TABS),
  },
  {
    key: "water",
    label: "Water",
    href: HEALTH_METRICS.water.href,
    accent: "sky",
    icon: GlassWater,
    routes: [HEALTH_METRICS.water.href],
  },
  {
    key: "activity",
    label: "Activity",
    href: HEALTH_METRICS.steps.href,
    accent: "violet",
    icon: Footprints,
    routes: hrefs(ACTIVITY_TABS),
  },
  {
    key: "weight",
    label: "Weight",
    href: HEALTH_METRICS.weight.href,
    accent: "rose",
    icon: Scale,
    routes: [HEALTH_METRICS.weight.href],
  },
  {
    key: "chat",
    label: "Chat",
    href: "/health/chat",
    accent: "indigo",
    icon: MessageCircle,
    routes: ["/health/chat"],
  },
  {
    key: "settings",
    label: "Settings",
    href: "/health/settings",
    accent: "slate",
    icon: Settings,
    routes: ["/health/settings"],
  },
];

// A metric's page for the same range (spec 8 HT-DASH-05) and anchor day
// (`?date=`, spec 11 HT-FIX-02). Only those are carried over: a dialog param
// such as `?add=` never follows a card link.
export function healthMetricHref(key: HealthMetricKey, range: HealthRange, date?: string | null): string {
  return buildHealthHref(HEALTH_METRICS[key].href, null, date ? { range, date } : { range });
}

export function matchesHealthRoute(pathname: string, route: string): boolean {
  if (route === "/health") return pathname === "/health";
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function isHealthNavItemActive(item: HealthNavItem, pathname: string): boolean {
  return item.routes.some((route) => matchesHealthRoute(pathname, route));
}

// Units shown as whole numbers in heroes and charts; nutrients in grams keep
// one decimal.
export function isWholeUnit(unit: string): boolean {
  return unit === "kcal" || unit === "ml" || unit === "steps" || unit === "min";
}

// ---------------------------------------------------------------------------
// Add registry (spec 9 HT-ADD-01)
// ---------------------------------------------------------------------------

// The four things a user can add. Every "+ Add" in the module resolves to one
// of these; components/health/health-add-registry.tsx maps each to its dialog.
export const HEALTH_ADD_KINDS = ["food", "water", "activity", "weight"] as const;
export type AddKind = (typeof HEALTH_ADD_KINDS)[number];

// The activity dialog opens either on steps (walking, steps field first) or
// on a workout (the last type used).
export type ActivityAddPreset = "steps" | "workout";

// Values a page can preset in the form it opens (HT-ADD-03). They apply when
// the dialog opens and never overwrite what the user then types.
export type HealthAddDefaults = { logDate?: string };

export type HealthAddTarget = { kind: AddKind; preset?: ActivityAddPreset; defaults?: HealthAddDefaults };

export type HealthAddOption = {
  // The chooser card's title, and the action a direct button names.
  label: string;
  action: string;
  description: string;
  accent: HealthAccent;
  icon: LucideIcon;
};

export const HEALTH_ADD_OPTIONS: Record<AddKind, HealthAddOption> = {
  food: {
    label: "Food",
    action: "Log food",
    description: "A meal or snack from the food catalog.",
    accent: "amber",
    icon: Apple,
  },
  water: {
    label: "Water",
    action: "Add water",
    description: "A glass, a bottle or your own amount.",
    accent: "sky",
    icon: GlassWater,
  },
  activity: {
    label: "Activity",
    action: "Log activity",
    description: "Steps, a walk, a run or a workout.",
    accent: "violet",
    icon: Dumbbell,
  },
  weight: {
    label: "Weight",
    action: "Log weigh-in",
    description: "Your weight and body measurements.",
    accent: "rose",
    icon: Scale,
  },
};

export function isAddKind(value: unknown): value is AddKind {
  return typeof value === "string" && (HEALTH_ADD_KINDS as readonly string[]).includes(value);
}

// `?add=steps` and `?add=workout` shipped with specs 7 and 8; they still work
// and open the activity dialog on that preset.
const ADD_PARAM_ALIASES: Record<string, HealthAddTarget> = {
  steps: { kind: "activity", preset: "steps" },
  workout: { kind: "activity", preset: "workout" },
};

// Reads `?add=`. Unknown values are ignored (null), never an error.
export function parseAddParam(value: string | string[] | null | undefined): HealthAddTarget | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  if (isAddKind(raw)) return { kind: raw };
  return ADD_PARAM_ALIASES[raw] ?? null;
}

// Routes with no "+ Add": onboarding and settings are forms already.
const ADD_HIDDEN_ROUTES = ["/health/onboarding", "/health/settings"] as const;

export function isHealthAddHidden(pathname: string): boolean {
  return ADD_HIDDEN_ROUTES.some((route) => matchesHealthRoute(pathname, route));
}

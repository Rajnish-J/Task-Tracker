import {
  CalendarClock,
  ChartPie,
  Droplet,
  FolderKanban,
  HeartPulse,
  ListChecks,
  MoveRight,
  ReceiptIndianRupee,
  Scale,
  Target,
  Utensils,
  type LucideIcon,
} from "lucide-react";

import { CHAT_TEMPLATES, FINANCE_TEMPLATES, HEALTH_TEMPLATES } from "@/lib/ai/chat-templates";
import type { Tracker } from "@/lib/ai/tool-catalog";

// Quick starts shown on the empty state of both chat surfaces: the /chat hero
// and the floating widget. The task wording is shared with the Android app.
export type ChatTemplate = { label: string; prompt: string; autoSend: boolean; icon: LucideIcon };

const withIcons = (templates: readonly Omit<ChatTemplate, "icon">[], icons: LucideIcon[]): ChatTemplate[] =>
  templates.map((template, index) => ({ ...template, icon: icons[index] }));

export const TEMPLATES: Record<Tracker, ChatTemplate[]> = {
  tasks: withIcons(CHAT_TEMPLATES, [FolderKanban, ListChecks, MoveRight, CalendarClock]),
  health: withIcons(HEALTH_TEMPLATES, [Utensils, Droplet, HeartPulse, Scale]),
  finance: withIcons(FINANCE_TEMPLATES, [ReceiptIndianRupee, ChartPie, Target, CalendarClock]),
};

// What the widget offers on each tracker's pages.
export const INTROS: Record<Tracker, string> = {
  tasks: "Ask me to create, update or move things on your boards.",
  health: "Ask me to log food, water, activity or weight, or how you are doing.",
  finance: "Ask me about your money, or to add and edit transactions. You confirm every change.",
};

// On the /chat page, which belongs to every tracker.
export const PAGE_INTRO =
  "Manage your tasks, health and finance by describing what you want — I can look things up, add them and change them for you.";
export const PAGE_TEMPLATES: ChatTemplate[] = [
  ...TEMPLATES.tasks,
  TEMPLATES.health[0],
  TEMPLATES.finance[1],
];

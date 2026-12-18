import { CalendarClock, FolderKanban, ListChecks, MoveRight } from "lucide-react";

import { CHAT_TEMPLATES } from "@/lib/ai/chat-templates";

// Quick starts shown on the empty state of both chat surfaces: the /chat hero
// and the floating widget. The wording is shared with the Android app.
const ICONS = [FolderKanban, ListChecks, MoveRight, CalendarClock];

export const TEMPLATES = CHAT_TEMPLATES.map((template, index) => ({ ...template, icon: ICONS[index] }));

export type ChatTemplate = (typeof TEMPLATES)[number];

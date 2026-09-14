import { CalendarClock, FolderKanban, ListChecks, MoveRight } from "lucide-react";

// Quick starts shown on the empty state of both chat surfaces: the /chat hero
// and the floating widget. `autoSend` sends immediately; the others prefill the
// composer so the user can finish the sentence.
export const TEMPLATES = [
  {
    icon: FolderKanban,
    label: "Create a project",
    prompt: "Create a new project called ",
    autoSend: false,
  },
  {
    icon: ListChecks,
    label: "Add a task with a checklist",
    prompt: "Add a task to ",
    autoSend: false,
  },
  {
    icon: MoveRight,
    label: "Move a task to another status",
    prompt: "Move the task ",
    autoSend: false,
  },
  {
    icon: CalendarClock,
    label: "What's due this week?",
    prompt: "What tasks are due this week across my boards?",
    autoSend: true,
  },
] as const;

export type ChatTemplate = (typeof TEMPLATES)[number];

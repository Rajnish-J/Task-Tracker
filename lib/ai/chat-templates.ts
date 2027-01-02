// Quick starts for an empty chat. `autoSend` sends at once; the others prefill
// the composer so the person can finish the sentence.
export const CHAT_TEMPLATES = [
  { label: "Create a project", prompt: "Create a new project called ", autoSend: false },
  { label: "Add a task with a checklist", prompt: "Add a task to ", autoSend: false },
  { label: "Move a task to another status", prompt: "Move the task ", autoSend: false },
  { label: "What's due this week?", prompt: "What tasks are due this week across my boards?", autoSend: true },
] as const;

type Template = { label: string; prompt: string; autoSend: boolean };

// The same for the trackers the web assistant also works in (CHAT-TRACK-05).
export const HEALTH_TEMPLATES: readonly Template[] = [
  { label: "Log my lunch", prompt: "Log my lunch: ", autoSend: false },
  { label: "Log a glass of water", prompt: "Log 250 ml of water", autoSend: true },
  { label: "How am I doing today?", prompt: "How am I doing against my health targets today?", autoSend: true },
  { label: "How has my weight changed?", prompt: "How has my weight changed over the last 30 days?", autoSend: true },
];

export const FINANCE_TEMPLATES: readonly Template[] = [
  { label: "Add an expense", prompt: "Add an expense of ₹", autoSend: false },
  { label: "Where did my money go this month?", prompt: "Where did my money go this month?", autoSend: true },
  { label: "Am I over any budget?", prompt: "Am I over any budget this month?", autoSend: true },
  { label: "What is due soon?", prompt: "Which recurring payments are due?", autoSend: true },
];

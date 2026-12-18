// Quick starts for an empty chat. `autoSend` sends at once; the others prefill
// the composer so the person can finish the sentence.
export const CHAT_TEMPLATES = [
  { label: "Create a project", prompt: "Create a new project called ", autoSend: false },
  { label: "Add a task with a checklist", prompt: "Add a task to ", autoSend: false },
  { label: "Move a task to another status", prompt: "Move the task ", autoSend: false },
  { label: "What's due this week?", prompt: "What tasks are due this week across my boards?", autoSend: true },
] as const;

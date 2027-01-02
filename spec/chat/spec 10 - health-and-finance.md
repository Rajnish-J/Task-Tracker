---
spec: "Health and Finance in the chat"
slug: health-and-finance
module: chat
status: built, not merged
branch: feat/chat-trackers
order: 10
depends_on: ["assistant-tools", "safe-deletes", "chat-interface"]
---

# Spec: Health and Finance in the chat

> Map: [Chat Assistant: wayfinder map](wayfinder-map.md) · overview: [README](README.md). No GitHub issue yet.

**Goal:** The one assistant can read and change all three trackers: Tasks, Health and Finance.

## 1. Decisions

| Question | Decision |
|---|---|
| Scope | One assistant for everything. Any chat can reach all three trackers |
| AI providers | Every model, including the Gemini backup, after a notice the user accepts |
| Confirmation | Health: deletes only. Finance: every add, edit and delete |

## 2. Main files

- `lib/ai/tools/health.ts`, `lib/ai/tools/finance.ts`: 13 and 16 tools
- `lib/ai/tool-catalog.ts`, `lib/ai/tool-set.ts`, `lib/ai/trackers.ts`: which tools a reply has
- `lib/ai/approvals.ts`, `app/api/chat/route.ts`
- `components/chat/`

## 3. Sections

### CHAT-TRACK-01 · Trackers opened when needed

- The tracker on screen and those the chat has already used are open from the start. Only their tools and ids are sent.
- `open_tracker` opens another in the middle of a reply. The model decides; no words are matched.
- New optional request fields: `trackers: true` and `page`. Without `trackers` the reply has only the task tools and the earlier instructions, so installed Android apps behave as before.
- A test holds Tasks under 1,800 tokens, and Health and Finance under 2,000 each.

### CHAT-TRACK-02 · Health and finance tools

- Each tool runs the schema and function of the app’s own form, for the session’s user.
- Money is rupees in and formatted text out. Totals come from the server.
- Nutrition comes from the catalog or from the user, never from the AI.
- An edit keeps every field it does not name.
- Left out: import, export, deleting all data, merging categories and first-time setup.

### CHAT-TRACK-03 · Permission

- Saved as `chat.trackers` in the user’s preferences, empty by default. The server checks it on every message.
- Without it, a tracker’s tools, ids and data are not sent, whatever the request says.
- The notice names Groq and Google, and says that Google’s free tier may use the data. It is shown in the widget on Health and Finance pages, in the chat when the assistant needs a tracker, and in Tools.
- Turning it off does not remove what earlier chats contain. Those messages are still sent when such a chat is continued.

### CHAT-TRACK-04 · Confirmation

- A change is checked first. One that could not work goes back to the AI as an error, and no card is shown.
- The card lists what will be added, or each value before and after. Its button says what it does; only deletes are red.
- `ChatApproval.argsEnc` holds the request, the time zone and the day it was asked, encrypted. Migration `0023_chat_approval_args.sql`, run with `npm run db:chat-approval-args`. **Apply it before releasing the code.**
- The request is checked again when the button is pressed.
- Older apps are not sent cards that are not deletes: they would label them “Delete”.

### CHAT-TRACK-05 · Interface

- Health and Finance have their own full chat pages, `/health/chat` and `/finance/chat`, with Chat in the side menu and the phone menu. They show the same chats as `/chat`.
- On phones, Chat takes the place of “Task Tracker” in the Health menu, which has no more room; the account menu switches trackers.
- The chat button is on Health and Finance pages. On phones in Finance it sits above the add button.
- Quick starts for each tracker, transaction cards, and Tools grouped by tracker.

### CHAT-TRACK-06 · Checks

- `npm run db:chat-trackers` runs all 29 tools against the database in `.env`, with temporary users that it removes.
- Unit tests, browser tests in `e2e/trackers.spec.ts`, and 31 phrases in `lib/ai/eval/phrases.ts`.

## 4. Known limits

- A finance change runs only after its button is pressed, so a new category cannot be used in the same reply.
- A new message cancels cards that are still waiting, as it does for deletes.
- Android has no health or finance chat yet.

## 5. Definition of done

- [ ] Migration applied to production before the release.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] `npm run chat:eval` run with the real model.
- [ ] Checked signed in, at desktop and phone widths, in light and dark.
